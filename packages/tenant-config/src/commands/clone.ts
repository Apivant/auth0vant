import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Command } from "commander";
import {
  isTenantConfigured,
  isValidTenantName,
  PromptSession,
  printStepDone,
  printStepInfo,
  printWarning,
  readTenantEnv,
} from "auth0vant/packages/core/src/index.js";
import { resolveTenantDirectory } from "../bootstrapTenant.js";
import {
  cloneEntity,
  cloneSingleFile,
  cloneSourceFileNames,
  type ClonedFile,
} from "../cloneEntity.js";
import {
  ENTITY_REGISTRY,
  entityLabel,
  findEntityDefinition,
  sortEntitiesByDisplayName,
  type EntityDefinition,
} from "../entityRegistry.js";
import { localEntityNames } from "../localEntityFiles.js";
import { stubMissingEnvValues } from "../pendingPlaceholders.js";
import { resolveFileTarget, type FileTarget } from "../resolveFileTarget.js";
import { resolveTenantDomain } from "../resolveTenantDomain.js";
import { resolveTenantType } from "../resolveTenantType.js";
import { selectMultiple } from "../selectMultiple.js";

interface CloneOptions {
  from?: string;
  to?: string;
  file?: string[];
  entity?: string[];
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

function collectPlaceholders(files: ClonedFile[], into: Set<string>): void {
  for (const file of files) {
    for (const name of file.placeholderNames) into.add(name);
  }
}

async function cloneAndReport(
  sourceTenantDir: string,
  destTenantDir: string,
  entity: EntityDefinition,
  placeholderNames: Set<string>
): Promise<void> {
  const cloned = await cloneEntity(sourceTenantDir, destTenantDir, entity);
  printStepDone(
    `Cloned ${cloned.length} ${entity.name} file${cloned.length === 1 ? "" : "s"}`
  );
  collectPlaceholders(cloned, placeholderNames);
}

// Adds a blank entry to the destination tenant's .env for every ##NAME## placeholder (see
// keywordPlaceholders.ts) found in whatever was just cloned, so push/import has something to
// fail loudly against instead of silently sending a blank secret - never overwrites a key that's
// already there, so re-running clone (or a value the user already filled in) is never clobbered.
// stubMissingEnvValues itself is shared with import's own pre-flight check
// (importPreflight.ts) - this is just the clone-specific "nothing to report" guard and message.
async function reportPendingPlaceholders(
  destTenantDir: string,
  destName: string,
  placeholderNames: Set<string>
): Promise<void> {
  if (placeholderNames.size === 0) return;

  const added = await stubMissingEnvValues(destTenantDir, placeholderNames);
  if (added.length === 0) return;
  printWarning(
    `Added ${added.length} blank env var${added.length === 1 ? "" : "s"} to ` +
      `tenants/${destName}/.env - fill ${added.length === 1 ? "it" : "them"} in before ` +
      `pushing: ${added.join(", ")}`
  );
}

// clone deliberately never asks for or writes domain/tenant type/M2M credentials itself - that's
// `init`'s job, and it already resumes an existing-but-incomplete tenant directory (checking
// exactly these same three things - see determineTenantToConfigure in commands/init.ts), so a
// tenant can be cloned into before or after it's been through `init`, in either order. This just
// surfaces whether that's already happened, using init's own definition of
// "configured" (no reimplementation, so the two can't quietly drift apart), rather than silently
// leaving someone to discover it's missing the first time `push` fails.
async function reportTenantConfigured(
  destTenantDir: string,
  destName: string
): Promise<void> {
  const env = await readTenantEnv(destTenantDir);
  const configured =
    isTenantConfigured(env) &&
    Boolean(resolveTenantDomain(destTenantDir)) &&
    Boolean(resolveTenantType(destTenantDir));

  if (configured) {
    printStepDone(`"${destName}" is already connected to Auth0 and ready to push.`);
  } else {
    printStepInfo(
      `"${destName}" isn't connected to Auth0 yet - run \`init\` to set its domain, tenant ` +
        `type, and credentials before pushing.`
    );
  }
}

// The bare `clone` fallback when none of --file/--entity/--all were given.
async function promptAndClone(
  sourceTenantDir: string,
  destTenantDir: string,
  prompts: PromptSession,
  placeholderNames: Set<string>
): Promise<void> {
  const localNames = await localEntityNames(sourceTenantDir);
  assert(
    localNames.length > 0,
    "Nothing local to clone - no entity directories exist yet for this tenant."
  );
  const sortedLocalEntities = sortEntitiesByDisplayName(
    localNames.map((name) => requireEntity(name))
  );

  const mode = await prompts.select<"all" | "entity" | "file">(
    "What do you want to clone?",
    [
      { label: "Everything already here locally", value: "all" },
      { label: "Specific entity types", value: "entity" },
      { label: "Specific entities", value: "file" },
    ]
  );

  if (mode === "all") {
    for (const name of localNames)
      await cloneAndReport(
        sourceTenantDir,
        destTenantDir,
        requireEntity(name),
        placeholderNames
      );
    return;
  }

  if (mode === "entity") {
    const chosenNames = await selectMultiple(
      prompts,
      "Which entity types?",
      sortedLocalEntities.map((e) => ({ label: entityLabel(e), value: e.name })),
      "Done - clone what's chosen"
    );
    for (const name of chosenNames)
      await cloneAndReport(
        sourceTenantDir,
        destTenantDir,
        requireEntity(name),
        placeholderNames
      );
    return;
  }

  // mode === "file" - loop so files from more than one entity type can be picked in one run.
  for (;;) {
    const entityName = await prompts.select(
      "Which entity type?",
      sortedLocalEntities.map((e) => ({ label: entityLabel(e), value: e.name }))
    );
    const entity = requireEntity(entityName);
    const fileNames = await cloneSourceFileNames(sourceTenantDir, entity);
    assert(fileNames.length > 0, `No local entities exist yet for "${entityName}".`);
    const chosenFiles = await selectMultiple(
      prompts,
      "Which entities?",
      fileNames.map((name) => ({ label: name, value: name })),
      "Done - clone what's chosen"
    );
    for (const baseFileName of chosenFiles) {
      const cloned = await cloneSingleFile(
        sourceTenantDir,
        destTenantDir,
        entity,
        baseFileName
      );
      printStepDone(`Cloned ${cloned.filePath}`);
      collectPlaceholders([cloned], placeholderNames);
    }

    const another = await prompts.confirm("Clone entities from another entity type too?");
    if (!another) return;
  }
}

async function runClone(options: CloneOptions, prompts: PromptSession): Promise<void> {
  const modesGiven = [
    options.file && options.file.length > 0 ? options.file : null,
    options.entity && options.entity.length > 0 ? options.entity : null,
    options.all || null,
  ].filter(Boolean).length;
  assert(modesGiven <= 1, "Pass only one of --file, --entity, or --all.");

  const tenantsRoot = join(process.cwd(), "tenants");

  let fileTargets: FileTarget[] = [];
  let sourceTenantName: string | undefined = options.from;

  if (options.file && options.file.length > 0) {
    fileTargets = options.file.map((path) =>
      resolveFileTarget(resolve(path), tenantsRoot)
    );
    const [first, ...rest] = fileTargets;
    assert(
      rest.every((target) => target.tenantName === first.tenantName),
      "All --file paths must belong to the same source tenant."
    );
    assert(
      !options.from || options.from === first.tenantName,
      `--from "${options.from}" doesn't match the tenant in --file's path ("${first.tenantName}")`
    );
    sourceTenantName = first.tenantName;
  }

  const { tenantName: resolvedSourceName, tenantDir: sourceTenantDir } =
    await resolveTenantDirectory(
      tenantsRoot,
      prompts,
      sourceTenantName,
      "Select a tenant to clone:"
    );

  const destName =
    options.to ??
    (await prompts.text("New or existing tenant folder name to clone into"));
  assert(
    isValidTenantName(destName),
    `Tenant folder name can only contain letters, numbers, "-", and "_" - got "${destName}"`
  );
  assert(
    destName !== resolvedSourceName,
    `--to can't be the same tenant as --from ("${destName}").`
  );

  // Either a brand-new name, or one already set up via `init` - both are fine, since init itself
  // just resumes an existing-but-incomplete tenant directory regardless of what's already in it
  // (see reportTenantConfigured below). mkdir is a no-op when the directory already exists.
  const destTenantDir = join(tenantsRoot, destName);
  await mkdir(destTenantDir, { recursive: true });

  const placeholderNames = new Set<string>();

  if (fileTargets.length > 0) {
    for (const target of fileTargets) {
      const cloned = await cloneSingleFile(
        sourceTenantDir,
        destTenantDir,
        requireEntity(target.entityName),
        target.baseFileName
      );
      printStepDone(`Cloned ${cloned.filePath}`);
      collectPlaceholders([cloned], placeholderNames);
    }
  } else if (options.entity && options.entity.length > 0) {
    for (const name of options.entity)
      await cloneAndReport(
        sourceTenantDir,
        destTenantDir,
        requireEntity(name),
        placeholderNames
      );
  } else if (options.all) {
    const names = await localEntityNames(sourceTenantDir);
    assert(
      names.length > 0,
      "Nothing local to clone - no entity directories exist yet for this tenant."
    );
    for (const name of names)
      await cloneAndReport(
        sourceTenantDir,
        destTenantDir,
        requireEntity(name),
        placeholderNames
      );
  } else {
    await promptAndClone(sourceTenantDir, destTenantDir, prompts, placeholderNames);
  }

  await reportPendingPlaceholders(destTenantDir, destName, placeholderNames);
  await reportTenantConfigured(destTenantDir, destName);
}

export function registerCloneCommand(program: Command): void {
  program
    .command("clone")
    .description(
      "Clone an existing tenant's local config into a new or already-initialized tenant " +
        "directory, stripping identifiers so every copied record is ready to import as new."
    )
    .option(
      "--from <tenant>",
      "source tenant directory name (skips interactive selection)"
    )
    .option(
      "--to <name>",
      "tenant directory name to clone into - new or existing (skips interactive prompt)"
    )
    .option("--file <path...>", "clone only these existing local files")
    .option("--entity <name...>", "clone every local file for these entity types")
    .option(
      "--all",
      "clone every entity type that already has local files for the source tenant",
      false
    )
    .action(async (options: CloneOptions) => {
      const prompts = new PromptSession();
      try {
        await runClone(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
