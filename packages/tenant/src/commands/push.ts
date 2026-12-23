import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Command } from "commander";
import {
  ManagementApiError,
  PromptSession,
  printStepDone,
  printStepInfo,
} from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../bootstrapTenant.js";
import {
  ENTITY_REGISTRY,
  entityLabel,
  findEntityDefinition,
  sortEntitiesByDisplayName,
  type Auth0ManagementApiClient,
  type EntityDefinition,
} from "../entityRegistry.js";
import {
  confirmAndRemoveMissingRecord,
  localEntityNames,
  localFileNames,
} from "../localEntityFiles.js";
import { runImportPreflightChecks } from "../importPreflight.js";
import {
  findNewLocalFiles,
  importSingleFile,
  pushEntity,
  pushSingleFile,
} from "../pushEntity.js";
import { reconcileAfterModulePublish } from "../reconcileModuleVersion.js";
import {
  confirmActionDeployment,
  reconcileActionTriggerBindings,
} from "../reconcileTriggerBindings.js";
import { resolveFileTarget } from "../resolveFileTarget.js";

interface PushOptions {
  tenant?: string;
  file?: string;
  entity?: string[];
  all: boolean;
  import: boolean;
  changedOnly: boolean;
  delete: boolean;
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

// Reconciles every "action-modules" publish a push/import just produced - a no-op list for every
// other entity, since reconcileAfterModulePublish only matters for that one. `skipConfirm` is
// --yes (see registerPushCommand), not --no-confirm - push has no other confirmation prompts
// today, so a dedicated flag was added rather than reusing watch's name for a different thing.
async function reportModulePublishes(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  entity: EntityDefinition,
  publishes: { baseFileName: string; response: Record<string, unknown> }[],
  skipConfirm: boolean
): Promise<void> {
  if (entity.name !== "action-modules") return;
  for (const { baseFileName, response } of publishes) {
    await reconcileAfterModulePublish(api, tenantDir, prompts, baseFileName, response, {
      skipConfirm,
    });
  }
}

// Reconciles trigger bindings for every "actions" push/import that just deployed - a no-op list
// for every other entity. `publishes` already only contains records whose publishAfterWrite
// actually ran - a push or import locally marked `all_changes_deployed: true` (see
// entityRegistry.ts's own "actions" entry; an import only ends up that way when
// confirmActionDeployment, just above each import call site, set it, since a brand-new action's
// own local file otherwise defaults to whatever it already said) - so no extra filtering is needed
// here - see reconcileTriggerBindings.ts's reconcileActionTriggerBindings for the add-only binding
// logic itself. `skipConfirm` is --yes, same flag reportModulePublishes above already answers to.
async function reportActionTriggerBindings(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  entity: EntityDefinition,
  publishes: { baseFileName: string; response: Record<string, unknown> }[],
  skipConfirm: boolean
): Promise<void> {
  if (entity.name !== "actions") return;
  for (const { baseFileName } of publishes) {
    await reconcileActionTriggerBindings(api, tenantDir, prompts, baseFileName, {
      skipConfirm,
    });
  }
}

// Surfaces the DNS record a newly created custom domain needs before it can verify - a no-op for
// every other entity. create()'s own response already carries this (CustomDomain's own
// `verification.methods`), it's just otherwise silent in a local file nobody's prompted to go
// open - this reads back the file --import just wrote rather than threading the raw response
// through, since importAllNewFiles only ever returns file paths for what it created. Only import
// (create) ever needs this - an existing, already-verified domain's regular push/update isn't
// reported here.
function reportCustomDomainVerification(
  entity: EntityDefinition,
  filePath: string
): void {
  if (entity.name !== "custom-domains") return;

  const record = JSON.parse(readFileSync(filePath, "utf-8")) as {
    domain?: string;
    verification?: { methods?: { name?: string; record?: string }[] };
  };
  const methods = record.verification?.methods ?? [];
  if (methods.length === 0) return;

  printStepInfo(`Add this DNS record to verify "${record.domain}":`);
  for (const method of methods) {
    printStepInfo(
      `  ${(method.name ?? "cname").toUpperCase()}  ${record.domain}  ->  ${method.record}`
    );
  }
}

async function pushAndReport(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  prompts: PromptSession,
  skipConfirm: boolean
): Promise<void> {
  const { pushed, newFiles, staleFiles, published } = await pushEntity(
    api,
    tenantDir,
    entity
  );
  printStepDone(
    `Pushed ${pushed.length} ${entity.name} file${pushed.length === 1 ? "" : "s"}`
  );
  if (newFiles.length > 0) {
    printStepInfo(
      `Skipped ${newFiles.length} new ${entity.name} file${newFiles.length === 1 ? "" : "s"} - ` +
        `run with --import to create ${newFiles.length === 1 ? "it" : "them"}.`
    );
  }
  for (const baseFileName of staleFiles) {
    await confirmAndRemoveMissingRecord(prompts, tenantDir, entity, baseFileName);
  }
  await reportModulePublishes(api, tenantDir, prompts, entity, published, skipConfirm);
  await reportActionTriggerBindings(
    api,
    tenantDir,
    prompts,
    entity,
    published,
    skipConfirm
  );
}

// Shared by --file and the interactive "specific file" picker.
async function pushSingleFileOrConfirmDeletion(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  prompts: PromptSession,
  skipConfirm: boolean
): Promise<void> {
  try {
    const { filePath, published } = await pushSingleFile(
      api,
      tenantDir,
      entity,
      baseFileName
    );
    printStepDone(`Pushed ${filePath}`);
    if (published) {
      await reportModulePublishes(
        api,
        tenantDir,
        prompts,
        entity,
        [{ baseFileName, response: published }],
        skipConfirm
      );
      await reportActionTriggerBindings(
        api,
        tenantDir,
        prompts,
        entity,
        [{ baseFileName, response: published }],
        skipConfirm
      );
    }
  } catch (err) {
    if (err instanceof ManagementApiError && err.status === 404) {
      await confirmAndRemoveMissingRecord(prompts, tenantDir, entity, baseFileName);
      return;
    }
    throw err;
  }
}

// Imports every new local file for one entity and reports on it - shared by --import --all's
// per-entity loop and by the "All" choice in both the single-entity and cross-entity file
// pickers below. Re-implements importAllNewFiles's own loop here (rather than delegating to it)
// so each file can go through runImportPreflightChecks first - pushEntity.ts stays deliberately
// prompt-free (see pushSingleFile's own comment), so the secret-scaffold confirm this needs has to
// live at this, command, layer instead.
async function importAllForEntityAndReport(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  tenantName: string,
  prompts: PromptSession,
  entity: EntityDefinition,
  skipConfirm: boolean
): Promise<void> {
  const newFiles = await findNewLocalFiles(tenantDir, entity);
  const created: string[] = [];
  const published: { baseFileName: string; response: Record<string, unknown> }[] = [];
  let skipped = 0;

  for (const baseFileName of newFiles) {
    const ready = await runImportPreflightChecks(
      prompts,
      tenantDir,
      tenantName,
      entity,
      baseFileName,
      skipConfirm
    );
    if (!ready) {
      skipped++;
      continue;
    }
    if (entity.name === "actions") {
      await confirmActionDeployment(tenantDir, prompts, baseFileName, skipConfirm);
    }
    const result = await importSingleFile(api, tenantDir, entity, baseFileName);
    created.push(result.filePath);
    if (result.published) published.push({ baseFileName, response: result.published });
  }

  printStepDone(
    `Imported ${created.length} new ${entity.name} file${created.length === 1 ? "" : "s"}`
  );
  if (skipped > 0) {
    printStepInfo(
      `Skipped ${skipped} ${entity.name} file${skipped === 1 ? "" : "s"} - fill in the env ` +
        `var(s) noted above, then re-run import.`
    );
  }
  created.forEach((filePath) => reportCustomDomainVerification(entity, filePath));
  await reportModulePublishes(api, tenantDir, prompts, entity, published, skipConfirm);
  await reportActionTriggerBindings(
    api,
    tenantDir,
    prompts,
    entity,
    published,
    skipConfirm
  );
}

// Imports one specific new local file and reports on it - shared by the single-entity and
// cross-entity file pickers below (picking one file out of a list, rather than "all").
async function importFileAndReport(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  tenantName: string,
  prompts: PromptSession,
  entity: EntityDefinition,
  baseFileName: string,
  skipConfirm: boolean
): Promise<void> {
  const ready = await runImportPreflightChecks(
    prompts,
    tenantDir,
    tenantName,
    entity,
    baseFileName,
    skipConfirm
  );
  if (!ready) {
    printStepInfo(
      `Skipped "${entity.name}/${baseFileName}" - fill in the env var(s) noted above, then ` +
        `re-run import.`
    );
    return;
  }

  if (entity.name === "actions") {
    await confirmActionDeployment(tenantDir, prompts, baseFileName, skipConfirm);
  }

  const { filePath, published } = await importSingleFile(
    api,
    tenantDir,
    entity,
    baseFileName
  );
  printStepDone(`Imported ${filePath}`);
  reportCustomDomainVerification(entity, filePath);
  if (published) {
    await reportModulePublishes(
      api,
      tenantDir,
      prompts,
      entity,
      [{ baseFileName, response: published }],
      skipConfirm
    );
    await reportActionTriggerBindings(
      api,
      tenantDir,
      prompts,
      entity,
      [{ baseFileName, response: published }],
      skipConfirm
    );
  }
}

// Shared by --import and the bare interactive fallback. `entity` is pre-resolved by the caller
// (from --entity or --all) - this only decides one vs. all *within* that single entity; looping
// across multiple entities (in dependency order) is runImport's job below.
async function importForEntity(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  tenantName: string,
  prompts: PromptSession,
  entity: EntityDefinition,
  importAll: boolean,
  skipConfirm: boolean
): Promise<void> {
  if (importAll) {
    await importAllForEntityAndReport(
      api,
      tenantDir,
      tenantName,
      prompts,
      entity,
      skipConfirm
    );
    return;
  }

  const newFiles = await findNewLocalFiles(tenantDir, entity);
  if (newFiles.length === 0) {
    printStepInfo(
      `Nothing new to import for "${entity.name}" - every local file already has a ` +
        `"${entity.identifierField}".`
    );
    return;
  }

  const choice = await prompts.select<string>(
    `Which new ${entity.name} file do you want to import?`,
    [
      { label: `All (${newFiles.length})`, value: "__all__" },
      ...newFiles.map((name) => ({ label: name, value: name })),
    ]
  );

  if (choice === "__all__") {
    await importAllForEntityAndReport(
      api,
      tenantDir,
      tenantName,
      prompts,
      entity,
      skipConfirm
    );
    return;
  }

  await importFileAndReport(
    api,
    tenantDir,
    tenantName,
    prompts,
    entity,
    choice,
    skipConfirm
  );
}

// Dependency order across entities is exactly ENTITY_REGISTRY's own registration order (today:
// "action-modules" before "actions", so a new action's module reference always resolves against
// a module that's already been created and published - see resolveActionModuleReferences.ts).
// Used whenever more than one entity type is being imported in the same run, regardless of
// whether the user named them via repeated --entity flags or --import --all picked them up
// implicitly - the user never has to know or state the order themselves.
function orderEntitiesByDependency(names: Iterable<string>): EntityDefinition[] {
  const requested = new Set(names);
  return ENTITY_REGISTRY.filter((entity) => requested.has(entity.name));
}

// Every registered entity that currently has at least one new (not yet imported) local file, in
// dependency order - what --import has anything at all to offer, across every entity type at
// once.
async function entitiesWithNewFiles(tenantDir: string): Promise<EntityDefinition[]> {
  const withNewFiles: EntityDefinition[] = [];
  for (const entity of ENTITY_REGISTRY) {
    if ((await findNewLocalFiles(tenantDir, entity)).length > 0)
      withNewFiles.push(entity);
  }
  return withNewFiles;
}

interface ImportCandidate {
  entity: EntityDefinition;
  baseFileName: string;
}

// Every new local file across the given (already dependency-ordered) entities, flattened into one
// list - what the bare `--import` fallback shows directly, instead of first asking "which entity
// type?" (confirmed with the user, 2026-12-12: --import should show what's actually importable,
// not gate it behind an entity-type choice first).
async function collectImportCandidates(
  tenantDir: string,
  entities: EntityDefinition[]
): Promise<ImportCandidate[]> {
  const candidates: ImportCandidate[] = [];
  for (const entity of entities) {
    for (const baseFileName of await findNewLocalFiles(tenantDir, entity)) {
      candidates.push({ entity, baseFileName });
    }
  }
  return candidates;
}

async function runImport(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  tenantName: string,
  prompts: PromptSession,
  options: { entity?: string[]; all: boolean; yes: boolean }
): Promise<void> {
  // --entity, given one or more times, always imports exactly those entities - in dependency
  // order, not the order they were passed in.
  if (options.entity && options.entity.length > 0) {
    for (const entity of orderEntitiesByDependency(options.entity)) {
      await importForEntity(
        api,
        tenantDir,
        tenantName,
        prompts,
        entity,
        options.all,
        options.yes
      );
    }
    return;
  }

  // --all with no --entity: import every new local file across every entity type, in dependency
  // order - no "which entity?" prompt, since there's no longer just one entity in play.
  if (options.all) {
    const withNewFiles = await entitiesWithNewFiles(tenantDir);
    if (withNewFiles.length === 0) {
      printStepInfo("Nothing new to import - no local file is missing an identifier.");
      return;
    }
    for (const entity of withNewFiles) {
      await importAllForEntityAndReport(
        api,
        tenantDir,
        tenantName,
        prompts,
        entity,
        options.yes
      );
    }
    return;
  }

  // Neither --entity nor --all: show every importable file directly, across every entity type
  // that has one - never an entity-type gate first, and exits immediately (no prompt at all)
  // when there's nothing new anywhere in this tenant.
  const withNewFiles = await entitiesWithNewFiles(tenantDir);
  if (withNewFiles.length === 0) {
    printStepInfo("Nothing new to import - no local file is missing an identifier.");
    return;
  }

  const candidates = await collectImportCandidates(tenantDir, withNewFiles);
  const choice = await prompts.select<string>("Which new file do you want to import?", [
    { label: `All (${candidates.length})`, value: "__all__" },
    ...candidates.map((candidate, index) => ({
      label: `${entityLabel(candidate.entity)}: ${candidate.baseFileName}`,
      value: String(index),
    })),
  ]);

  if (choice === "__all__") {
    for (const entity of withNewFiles) {
      await importAllForEntityAndReport(
        api,
        tenantDir,
        tenantName,
        prompts,
        entity,
        options.yes
      );
    }
    return;
  }

  const { entity, baseFileName } = candidates[Number(choice)]!;
  await importFileAndReport(
    api,
    tenantDir,
    tenantName,
    prompts,
    entity,
    baseFileName,
    options.yes
  );
}

// The bare `push` fallback when none of --file/--entity/--all/--import were given.
async function promptAndPush(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  tenantName: string,
  prompts: PromptSession,
  skipConfirm: boolean
): Promise<void> {
  const mode = await prompts.select<"file" | "entity" | "all" | "import">(
    "What do you want to push?",
    [
      { label: "A specific entity", value: "file" },
      { label: "A specific entity type", value: "entity" },
      { label: "Everything already here locally", value: "all" },
      { label: "Import new files", value: "import" },
    ]
  );

  if (mode === "import") {
    await runImport(api, tenantDir, tenantName, prompts, {
      all: false,
      yes: skipConfirm,
    });
    return;
  }

  if (mode === "all") {
    const names = await localEntityNames(tenantDir);
    assert(
      names.length > 0,
      "Nothing local to push - no entity directories exist yet for this tenant."
    );
    for (const name of names)
      await pushAndReport(api, tenantDir, requireEntity(name), prompts, skipConfirm);
    return;
  }

  if (mode === "entity") {
    const entity = await prompts.select(
      "Which entity type?",
      sortEntitiesByDisplayName(ENTITY_REGISTRY).map((e) => ({
        label: entityLabel(e),
        value: e,
      }))
    );
    await pushAndReport(api, tenantDir, entity, prompts, skipConfirm);
    return;
  }

  // mode === "file" - only offer files that are actually pushable (already have an
  // identifierField); a new file belongs to the "Import new files" mode instead.
  const localNames = await localEntityNames(tenantDir);
  assert(
    localNames.length > 0,
    "No local entity directories exist yet to pick an entity from."
  );
  const entityName = await prompts.select(
    "Which entity type?",
    sortEntitiesByDisplayName(localNames.map((name) => requireEntity(name))).map((e) => ({
      label: entityLabel(e),
      value: e.name,
    }))
  );
  const entity = requireEntity(entityName);
  const allFileNames = await localFileNames(tenantDir, entity);
  const newFileNames = new Set(await findNewLocalFiles(tenantDir, entity));
  const pushableFileNames = allFileNames.filter((name) => !newFileNames.has(name));
  assert(
    pushableFileNames.length > 0,
    `No existing ${entity.name} entities to push - use "Import new files" instead.`
  );
  // Nothing to pick between when there's only one candidate (always true for a singleton, e.g.
  // "email-provider"'s one "provider" file) - skip straight to it instead of a pointless prompt.
  const baseFileName =
    pushableFileNames.length === 1
      ? pushableFileNames[0]!
      : await prompts.select(
          "Which entity?",
          pushableFileNames.map((name) => ({ label: name, value: name }))
        );
  await pushSingleFileOrConfirmDeletion(
    api,
    tenantDir,
    entity,
    baseFileName,
    prompts,
    skipConfirm
  );
}

async function runPush(options: PushOptions, prompts: PromptSession): Promise<void> {
  assert(
    !options.delete,
    "--delete is not implemented on push - use the separate `delete` command instead, which " +
      "requires a DELETE-type tenant."
  );
  assert(!options.changedOnly, "--changed-only is not implemented yet.");

  const tenantsRoot = join(process.cwd(), "tenants");

  if (options.file) {
    assert(!options.import, "Pass either --file or --import, not both.");
    const target = resolveFileTarget(resolve(options.file), tenantsRoot);
    assert(
      !options.tenant || options.tenant === target.tenantName,
      `--tenant "${options.tenant}" doesn't match the tenant in --file's path ("${target.tenantName}")`
    );
    const { tenantDir, api } = await bootstrapTenant(
      tenantsRoot,
      prompts,
      target.tenantName,
      { requireWriteAccess: true }
    );
    await pushSingleFileOrConfirmDeletion(
      api,
      tenantDir,
      requireEntity(target.entityName),
      target.baseFileName,
      prompts,
      options.yes
    );
    return;
  }

  const { tenantName, tenantDir, api } = await bootstrapTenant(
    tenantsRoot,
    prompts,
    options.tenant,
    { requireWriteAccess: true }
  );

  // --entity/--all are modifiers of --import (which entity, and whether to skip its
  // one-or-all prompt) rather than competing modes, so check for --import first.
  if (options.import) {
    await runImport(api, tenantDir, tenantName, prompts, options);
    return;
  }

  assert(
    !(options.entity && options.entity.length > 0) || !options.all,
    "Pass only one of --entity or --all."
  );

  if (options.entity && options.entity.length > 0) {
    for (const name of options.entity)
      await pushAndReport(api, tenantDir, requireEntity(name), prompts, options.yes);
    return;
  }

  if (options.all) {
    const names = await localEntityNames(tenantDir);
    if (names.length === 0) {
      printStepInfo(
        "Nothing local to push - no entity directories exist yet for this tenant."
      );
      return;
    }
    for (const name of names)
      await pushAndReport(api, tenantDir, requireEntity(name), prompts, options.yes);
    return;
  }

  await promptAndPush(api, tenantDir, tenantName, prompts, options.yes);
}

export function registerPushCommand(program: Command): void {
  program
    .command("push")
    .description("Push local tenant config to Auth0.")
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .option("--file <path>", "push only the existing record whose local file this is")
    .option(
      "--entity <name...>",
      "push every existing local record for these entity types"
    )
    .option("--all", "push every existing local record for every entity type", false)
    .option(
      "--import",
      "create new local records (ones with no identifier yet) instead of updating " +
        "existing ones - combine with --entity (one or more) or --all to skip the " +
        "one-or-all prompt; with more than one entity type involved, they're imported in " +
        "dependency order (e.g. action-modules before actions) regardless of flag order",
      false
    )
    .option("--changed-only", "push only files changed since the last pull/push", false)
    .option(
      "--delete",
      "not implemented - use the separate `delete` command instead",
      false
    )
    .option(
      "--yes",
      "skip the confirmation before bumping and redeploying any action affected by an " +
        "action module version publish, and (during --import) decline any secret-placeholder-" +
        "scaffold prompt rather than asking - there's no way to supply an env var name " +
        "non-interactively",
      false
    )
    .action(async (options: PushOptions) => {
      const prompts = new PromptSession();
      try {
        await runPush(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
