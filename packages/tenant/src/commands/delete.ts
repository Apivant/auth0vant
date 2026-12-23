import { strict as assert } from "node:assert";
import { join, resolve } from "node:path";
import type { Command } from "commander";
import {
  PromptSession,
  printStepDone,
  printStepInfo,
  printWarning,
} from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../bootstrapTenant.js";
import {
  canDeleteEntity,
  deleteEventStreamDestinationAction,
  deleteRemoteRecords,
  deleteSingleFile,
  describeActionReference,
  eventStreamDestinationActionId,
  planRemoteDeletion,
} from "../deleteEntity.js";
import {
  ENTITY_REGISTRY,
  entityLabel,
  findEntityDefinition,
  sortEntitiesByDisplayName,
  type Auth0ManagementApiClient,
  type EntityDefinition,
} from "../entityRegistry.js";
import {
  hasCodeSidecars,
  localEntityNames,
  localFileNames,
  localRecordsById,
  readEntityRecord,
} from "../localEntityFiles.js";
import { reconcileActionModuleDeletion } from "../reconcileModuleVersion.js";
import { resolveFileTarget } from "../resolveFileTarget.js";
import { resolveTenantDomain } from "../resolveTenantDomain.js";
import chalk from "chalk";

interface DeleteOptions {
  tenant?: string;
  file?: string;
  entity?: string[];
  all: boolean;
  yes: boolean;
}

function requireEntity(name: string): EntityDefinition {
  const entity = findEntityDefinition(name);
  assert(
    entity,
    `Unknown entity "${name}". Known entities: ${ENTITY_REGISTRY.map((e) => e.name).join(", ")}`
  );
  return entity;
}

function fileLabel(entity: EntityDefinition, baseFileName: string): string {
  return hasCodeSidecars(entity)
    ? `${entity.name}/${baseFileName}/`
    : `${entity.name}/${baseFileName}.json`;
}

// Every local "actions" file, minus the ones describeActionReference says are still referenced by
// another entity (an event stream's own destination, or a token-exchange-profiles file's own
// `action`) - deleting one of those directly 409s ("bound to a trigger"), so they're hidden from
// this picker entirely, each with its own reason, rather than offered and left to fail (confirmed
// with the user 2026-12-23). deleteEntity.ts's own assertActionNotReferenced still backstops
// --file/the orphan sweep for the same reason, since this filtering only ever covers the
// interactive picker here. A no-op, returning every file name unchanged, for every other entity.
async function visibleFileNames(
  tenantDir: string,
  entity: EntityDefinition,
  prompts: PromptSession
): Promise<string[]> {
  const fileNames = await localFileNames(tenantDir, entity);
  if (entity.name !== "actions") return fileNames;

  const visible: string[] = [];
  const hidden: { baseFileName: string; reason: string }[] = [];
  for (const baseFileName of fileNames) {
    const record = await readEntityRecord(tenantDir, entity, baseFileName);
    const reason = await describeActionReference(tenantDir, record);
    if (reason) {
      hidden.push({ baseFileName, reason });
    } else {
      visible.push(baseFileName);
    }
  }

  if (hidden.length > 0) {
    printStepInfo(
      `${hidden.length} action${hidden.length === 1 ? "" : "s"} hidden - still referenced:`
    );
    for (const { baseFileName, reason } of hidden) {
      prompts.print(chalk.gray(`  - ${baseFileName}: ${reason}`));
    }
  }
  return visible;
}

// A human-readable label for an action id - its own local file's path when one still represents
// it locally (the common case), or just the bare id when it's since become orphaned. Used to name
// the action a cascading event-stream delete is also about to remove, both in the upfront
// confirmation and in what gets printed once it's actually gone.
async function describeActionById(tenantDir: string, actionId: string): Promise<string> {
  const actionsEntity = findEntityDefinition("actions");
  if (!actionsEntity) return actionId;
  const baseFileName = (await localRecordsById(tenantDir, actionsEntity)).get(actionId);
  return baseFileName ? `actions/${baseFileName}.json` : actionId;
}

// Reconciles every Action referencing a module that was just deleted - a no-op for every other
// entity, since reconcileActionModuleDeletion only matters for "action-modules". `moduleNames` are
// the deleted module's own names (fileLabel-stable, same as entity.fileName(record)).
async function reportModuleDeletions(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  entity: EntityDefinition,
  moduleNames: string[],
  skipConfirm: boolean
): Promise<void> {
  if (entity.name !== "action-modules") return;
  for (const moduleName of moduleNames) {
    await reconcileActionModuleDeletion(api, tenantDir, prompts, moduleName, {
      skipConfirm,
    });
  }
}

// Plans, confirms (unless skipConfirm), then deletes every orphaned remote record for one entity
// type - a local file whose own id isn't live either is only ever reported (localOnlyFileNames),
// never acted on here, since that's a different problem (see deleteEntity.ts's own comment).
// `domain` is named in both the warning and the confirmation itself - this is permanent and
// irreversible, so the message should never leave which real tenant is about to lose records to
// guesswork.
async function deleteOrphansAndReport(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  prompts: PromptSession,
  skipConfirm: boolean,
  domain: string
): Promise<void> {
  assert(
    !entity.isSingleton,
    `"${entity.name}" is a singleton - there are no orphaned records to scan for (there's only ` +
      `ever the one, always live). Use --file instead.`
  );
  assert(
    canDeleteEntity(entity),
    `"${entity.name}" has no way to remove a record from the tenant - use --file to remove ` +
      `its local file instead; there's never anything to delete remotely for it.`
  );
  const { orphanedRemoteRecords, localOnlyFileNames } = await planRemoteDeletion(
    api,
    tenantDir,
    entity
  );

  if (localOnlyFileNames.length > 0) {
    printStepInfo(
      `${localOnlyFileNames.length} local ${entity.name} file` +
        `${localOnlyFileNames.length === 1 ? "" : "s"} ` +
        `${localOnlyFileNames.length === 1 ? "doesn't" : "don't"} exist on the tenant ` +
        `(left alone): ${localOnlyFileNames.join(", ")}`
    );
  }

  if (orphanedRemoteRecords.length === 0) {
    printStepDone(
      `No orphaned ${entity.name} records on the tenant - nothing to delete.`
    );
    return;
  }

  // "event-streams" with an `action` destination also deletes that action - named here, up front,
  // for every orphan that cascades this way (confirmed with the user 2026-12-23: this has to be
  // clear in the confirmation prompt, not just a surprise afterward).
  const cascadeLabels = new Map<string, string>();
  if (entity.name === "event-streams") {
    for (const record of orphanedRemoteRecords) {
      const actionId = eventStreamDestinationActionId(entity, record.record);
      if (actionId) {
        cascadeLabels.set(record.id, await describeActionById(tenantDir, actionId));
      }
    }
  }

  printWarning(
    `About to permanently delete ${orphanedRemoteRecords.length} ${entity.name} record` +
      `${orphanedRemoteRecords.length === 1 ? "" : "s"} from "${domain}" - no local file ` +
      `represents ${orphanedRemoteRecords.length === 1 ? "it" : "them"}:`
  );
  for (const record of orphanedRemoteRecords) {
    const cascadeLabel = cascadeLabels.get(record.id);
    prompts.print(
      `  - ${record.label} (${record.id})` +
        (cascadeLabel ? ` - also deletes its destination action (${cascadeLabel})` : "")
    );
  }

  const confirmed =
    skipConfirm ||
    (await prompts.confirm(
      `Delete ${orphanedRemoteRecords.length} ${entity.name} record` +
        `${orphanedRemoteRecords.length === 1 ? "" : "s"} from "${domain}"?`
    ));
  if (!confirmed) {
    printStepInfo("Skipped - nothing deleted.");
    return;
  }

  const deleted = await deleteRemoteRecords(
    api,
    tenantDir,
    entity,
    orphanedRemoteRecords
  );
  printStepDone(
    `Deleted ${deleted.length} ${entity.name} record${deleted.length === 1 ? "" : "s"}`
  );

  const deletedIds = new Set(deleted);
  for (const record of orphanedRemoteRecords) {
    if (!deletedIds.has(record.id)) continue;
    const deletedActionLabel = await deleteEventStreamDestinationAction(
      api,
      tenantDir,
      entity,
      record.record
    );
    if (deletedActionLabel) {
      printStepDone(`Also deleted its destination action (${deletedActionLabel})`);
    }
  }

  const deletedLabels = orphanedRemoteRecords
    .filter((record) => deletedIds.has(record.id))
    .map((record) => record.label);
  await reportModuleDeletions(
    api,
    tenantDir,
    prompts,
    entity,
    deletedLabels,
    skipConfirm
  );
}

// Confirms (unless skipConfirm), then deletes the one record a local file represents, remotely
// and locally.
async function deleteSingleFileAndReport(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  prompts: PromptSession,
  skipConfirm: boolean,
  domain: string
): Promise<void> {
  const label = fileLabel(entity, baseFileName);
  // Read once, up front - an "event-streams" file's own `destination` is only ever available
  // before it's deleted, needed both for the confirmation message below and, after a "yes", for
  // the cascade itself (deleteEventStreamDestinationAction).
  const record = await readEntityRecord(tenantDir, entity, baseFileName);
  const cascadeActionId = eventStreamDestinationActionId(entity, record);
  const confirmMessage = cascadeActionId
    ? `Permanently delete "${label}" from "${domain}" and locally - this will also delete its ` +
      `destination action (${await describeActionById(tenantDir, cascadeActionId)})?`
    : `Permanently delete "${label}" from "${domain}" and locally?`;

  const confirmed = skipConfirm || (await prompts.confirm(confirmMessage));
  if (!confirmed) {
    printStepInfo("Skipped - nothing deleted.");
    return;
  }

  await deleteSingleFile(api, tenantDir, entity, baseFileName);
  printStepDone(`Deleted ${label}`);

  const deletedActionLabel = await deleteEventStreamDestinationAction(
    api,
    tenantDir,
    entity,
    record
  );
  if (deletedActionLabel) {
    printStepDone(`Also deleted its destination action (${deletedActionLabel})`);
  }

  await reportModuleDeletions(
    api,
    tenantDir,
    prompts,
    entity,
    [baseFileName],
    skipConfirm
  );
}

// The bare `delete` fallback when none of --file/--entity/--all were given - always confirms,
// same as every other interactive path through this command (--yes only applies to the flag
// modes, meant for scripting).
async function promptAndDelete(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  domain: string
): Promise<void> {
  const mode = await prompts.select<"file" | "entity" | "all">(
    "What do you want to delete?",
    [
      {
        label: "A specific entity (removes it from the tenant and locally)",
        value: "file",
      },
      {
        label: "Remote records with no local file, for a specific entity type",
        value: "entity",
      },
      {
        label: "Remote records with no local file, for every entity type",
        value: "all",
      },
    ]
  );

  if (mode === "all") {
    // Orphan-scanning needs a list() to diff against - a singleton never has one, and an entity
    // with no way to remove a record remotely (canDeleteEntity) has nothing this sweep could ever
    // do - both are left out entirely (their only delete path is --file, local-only - see
    // deleteOrphansAndReport's own asserts).
    for (const entity of ENTITY_REGISTRY.filter(
      (e) => !e.isSingleton && canDeleteEntity(e)
    )) {
      await deleteOrphansAndReport(api, tenantDir, entity, prompts, false, domain);
    }
    return;
  }

  if (mode === "entity") {
    const entity = await prompts.select(
      "Which entity type?",
      sortEntitiesByDisplayName(
        ENTITY_REGISTRY.filter((e) => !e.isSingleton && canDeleteEntity(e))
      ).map((e) => ({
        label: entityLabel(e),
        value: e,
      }))
    );
    await deleteOrphansAndReport(api, tenantDir, entity, prompts, false, domain);
    return;
  }

  // mode === "file"
  const localNames = await localEntityNames(tenantDir);
  // An entity with neither delete() nor deleteByBlanking - singleton or not (settings, pages,
  // mfa, branding, triggers, prompts-text) - has no file worth offering here: its local file is
  // just a snapshot the next pull regenerates unchanged, so "deleting" it isn't a real action
  // (confirmed with the user, 2026-12-16). See deleteEntity.ts's own canDeleteEntity.
  const deletableLocalNames = localNames
    .map((name) => requireEntity(name))
    .filter(canDeleteEntity);
  assert(
    deletableLocalNames.length > 0,
    "No local entities exist yet that can actually be deleted."
  );
  const entityName = await prompts.select(
    "Which entity type?",
    sortEntitiesByDisplayName(deletableLocalNames).map((e) => ({
      label: entityLabel(e),
      value: e.name,
    }))
  );
  const entity = requireEntity(entityName);
  const fileNames = await visibleFileNames(tenantDir, entity, prompts);
  assert(fileNames.length > 0, `No local entities exist yet for "${entityName}".`);
  // Always asked, even with only one candidate (confirmed with the user 2026-12-23) - a deletion
  // is irreversible, so the one being targeted should always be an explicit choice, not an
  // automatic skip past the only option that happened to be there.
  const baseFileName = await prompts.select(
    "Which entity?",
    fileNames.map((name) => ({ label: name, value: name }))
  );
  await deleteSingleFileAndReport(
    api,
    tenantDir,
    entity,
    baseFileName,
    prompts,
    false,
    domain
  );
}

async function runDelete(options: DeleteOptions, prompts: PromptSession): Promise<void> {
  const modesGiven = [options.file, options.entity, options.all || null].filter(
    Boolean
  ).length;
  assert(modesGiven <= 1, "Pass only one of --file, --entity, or --all.");

  const tenantsRoot = join(process.cwd(), "tenants");

  if (options.file) {
    const target = resolveFileTarget(resolve(options.file), tenantsRoot);
    assert(
      !options.tenant || options.tenant === target.tenantName,
      `--tenant "${options.tenant}" doesn't match the tenant in --file's path ("${target.tenantName}")`
    );
    const targetEntity = requireEntity(target.entityName);
    // Fails immediately, before even bootstrapping the tenant - same reasoning as the DELETE-type
    // check just below. See canDeleteEntity's own comment for why this entity's files aren't real
    // delete targets.
    assert(
      canDeleteEntity(targetEntity),
      `"${targetEntity.name}" records can't be deleted - there's nothing this tool can remove ` +
        `remotely for one, and its local file is just a snapshot the next pull regenerates ` +
        `unchanged.`
    );
    // Fails immediately if this tenant isn't DELETE type - before an API client is even built.
    const { tenantName, tenantDir, api } = await bootstrapTenant(
      tenantsRoot,
      prompts,
      target.tenantName,
      { requireDeleteAccess: true }
    );
    // bootstrapTenant already asserted this tenant has a resolvable domain, so this can only
    // fail to re-resolve one here if something changed underneath it mid-run - tenantName is a
    // reasonable enough fallback label for that edge case, not worth a second hard failure.
    const domain = resolveTenantDomain(tenantDir) ?? tenantName;
    await deleteSingleFileAndReport(
      api,
      tenantDir,
      targetEntity,
      target.baseFileName,
      prompts,
      options.yes,
      domain
    );
    return;
  }

  const { tenantName, tenantDir, api } = await bootstrapTenant(
    tenantsRoot,
    prompts,
    options.tenant,
    { requireDeleteAccess: true }
  );
  const domain = resolveTenantDomain(tenantDir) ?? tenantName;

  if (options.entity && options.entity.length > 0) {
    for (const name of options.entity) {
      await deleteOrphansAndReport(
        api,
        tenantDir,
        requireEntity(name),
        prompts,
        options.yes,
        domain
      );
    }
    return;
  }

  if (options.all) {
    // See promptAndDelete's own "all" branch - neither a singleton nor an entity with no way to
    // remove a record remotely has any orphans this sweep could ever act on.
    for (const entity of ENTITY_REGISTRY.filter(
      (e) => !e.isSingleton && canDeleteEntity(e)
    )) {
      await deleteOrphansAndReport(api, tenantDir, entity, prompts, options.yes, domain);
    }
    return;
  }

  await promptAndDelete(api, tenantDir, prompts, domain);
}

export function registerDeleteCommand(program: Command): void {
  program
    .command("delete")
    .description(
      "Permanently delete records from Auth0. Requires a DELETE tenant - fails immediately " +
        "for any other tenant_type."
    )
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .option(
      "--file <path>",
      "delete only the record this local file represents, from the tenant and locally"
    )
    .option(
      "--entity <name...>",
      "delete every remote record for these entity types that has no local file"
    )
    .option(
      "--all",
      "delete every remote record, for every entity type, that has no local file",
      false
    )
    .option("--yes", "skip the confirmation prompt before deleting", false)
    .action(async (options: DeleteOptions) => {
      const prompts = new PromptSession();
      try {
        await runDelete(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
