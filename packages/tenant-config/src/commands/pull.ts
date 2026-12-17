import { strict as assert } from "node:assert";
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
import { pullEntity, pullSingleFile } from "../pullEntity.js";
import { resolveFileTarget } from "../resolveFileTarget.js";

interface PullOptions {
  tenant?: string;
  file?: string;
  entity?: string[];
  local: boolean;
  all: boolean;
}

function requireEntity(name: string): EntityDefinition {
  const entity = findEntityDefinition(name);
  assert(
    entity,
    `Unknown entity "${name}". Known entities: ${ENTITY_REGISTRY.map((e) => e.name).join(", ")}`
  );
  return entity;
}

async function pullAndReport(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  prompts: PromptSession
): Promise<void> {
  const { pulled, staleFiles } = await pullEntity(api, tenantDir, entity);
  printStepDone(
    `Pulled ${pulled.length} ${entity.name} file${pulled.length === 1 ? "" : "s"}`
  );
  for (const baseFileName of staleFiles) {
    await confirmAndRemoveMissingRecord(prompts, tenantDir, entity, baseFileName);
  }
}

// Shared by --file and the interactive "specific file" picker - pullEntity (bulk) can't hit this,
// since it lists fresh from the API rather than re-fetching a local file's own id.
async function pullSingleFileOrConfirmDeletion(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  prompts: PromptSession
): Promise<void> {
  try {
    const filePath = await pullSingleFile(api, tenantDir, entity, baseFileName);
    printStepDone(`Pulled ${filePath}`);
  } catch (err) {
    if (err instanceof ManagementApiError && err.status === 404) {
      await confirmAndRemoveMissingRecord(prompts, tenantDir, entity, baseFileName);
      return;
    }
    throw err;
  }
}

// The bare `pull` fallback when none of --file/--entity/--local/--all were given - always reads
// what's local to build its menus, same as --file/--entity do when a value is actually typed out.
async function promptAndPull(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession
): Promise<void> {
  const mode = await prompts.select<"file" | "entity" | "local" | "all">(
    "What do you want to pull?",
    [
      { label: "A specific entity", value: "file" },
      { label: "A specific entity type", value: "entity" },
      { label: "Everything already here locally", value: "local" },
      { label: "Everything this CLI supports", value: "all" },
    ]
  );

  if (mode === "all") {
    for (const entity of ENTITY_REGISTRY)
      await pullAndReport(api, tenantDir, entity, prompts);
    return;
  }

  if (mode === "local") {
    const names = await localEntityNames(tenantDir);
    assert(
      names.length > 0,
      "Nothing local to pull - no entity directories exist yet for this tenant."
    );
    for (const name of names)
      await pullAndReport(api, tenantDir, requireEntity(name), prompts);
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
    await pullAndReport(api, tenantDir, entity, prompts);
    return;
  }

  const localNames = await localEntityNames(tenantDir);
  assert(
    localNames.length > 0,
    "No local entity directories exist yet to pick an entity from - pull an entity type first."
  );
  const entityName = await prompts.select(
    "Which entity type?",
    sortEntitiesByDisplayName(localNames.map((name) => requireEntity(name))).map((e) => ({
      label: entityLabel(e),
      value: e.name,
    }))
  );
  const entity = requireEntity(entityName);
  const fileNames = await localFileNames(tenantDir, entity);
  assert(fileNames.length > 0, `No local entities exist yet for "${entityName}".`);
  // Nothing to pick between when there's only one candidate (always true for a singleton, e.g.
  // "email-provider"'s one "provider" file) - skip straight to it instead of a pointless prompt.
  const baseFileName =
    fileNames.length === 1
      ? fileNames[0]!
      : await prompts.select(
          "Which entity?",
          fileNames.map((name) => ({ label: name, value: name }))
        );
  await pullSingleFileOrConfirmDeletion(api, tenantDir, entity, baseFileName, prompts);
}

async function runPull(options: PullOptions, prompts: PromptSession): Promise<void> {
  const modesGiven = [
    options.file,
    options.entity,
    options.local || null,
    options.all || null,
  ].filter(Boolean).length;
  assert(modesGiven <= 1, "Pass only one of --file, --entity, --local, or --all.");

  const tenantsRoot = join(process.cwd(), "tenants");

  if (options.file) {
    const target = resolveFileTarget(resolve(options.file), tenantsRoot);
    assert(
      !options.tenant || options.tenant === target.tenantName,
      `--tenant "${options.tenant}" doesn't match the tenant in --file's path ("${target.tenantName}")`
    );
    const { tenantDir, api } = await bootstrapTenant(
      tenantsRoot,
      prompts,
      target.tenantName
    );
    await pullSingleFileOrConfirmDeletion(
      api,
      tenantDir,
      requireEntity(target.entityName),
      target.baseFileName,
      prompts
    );
    return;
  }

  const { tenantDir, api } = await bootstrapTenant(tenantsRoot, prompts, options.tenant);

  if (options.entity && options.entity.length > 0) {
    for (const name of options.entity)
      await pullAndReport(api, tenantDir, requireEntity(name), prompts);
    return;
  }

  if (options.local) {
    const names = await localEntityNames(tenantDir);
    if (names.length === 0) {
      printStepInfo(
        "Nothing local to pull - no entity directories exist yet for this tenant."
      );
      return;
    }
    for (const name of names)
      await pullAndReport(api, tenantDir, requireEntity(name), prompts);
    return;
  }

  if (options.all) {
    for (const entity of ENTITY_REGISTRY)
      await pullAndReport(api, tenantDir, entity, prompts);
    return;
  }

  await promptAndPull(api, tenantDir, prompts);
}

export function registerPullCommand(program: Command): void {
  program
    .command("pull")
    .description(
      "Pull tenant config from Auth0 into local files (read-only against the API)."
    )
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .option("--file <path>", "pull only the entity whose local file this is")
    .option("--entity <name...>", "pull only these entity types")
    .option("--local", "limit to entity types/files that already exist locally", false)
    .option("--all", "pull every entity type the tenant supports", false)
    .action(async (options: PullOptions) => {
      const prompts = new PromptSession();
      try {
        await runPull(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
