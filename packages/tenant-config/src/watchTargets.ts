import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import {
  ENTITY_REGISTRY,
  entityLabel,
  findEntityDefinition,
  sortEntitiesByDisplayName,
  type EntityDefinition,
} from "./entityRegistry.js";
import { localEntityNames, localFileNames } from "./localEntityFiles.js";
import { resolveFileTarget } from "./resolveFileTarget.js";

export interface WatchTarget {
  entity: EntityDefinition;
  // Only these base file names (without ".json") are reacted to - undefined means every file
  // already in (or later added to) the entity's directory.
  fileNames?: Set<string>;
}

function requireEntity(name: string): EntityDefinition {
  const entity = findEntityDefinition(name);
  assert(
    entity,
    `Unknown entity "${name}". Known entities: ${ENTITY_REGISTRY.map((e) => e.name).join(", ")}`
  );
  return entity;
}

// One target per entity type that already has a local directory for this tenant - shared by the
// interactive "Everything already here locally" choice and --all, so both stay in lockstep instead
// of drifting into two slightly different ideas of "everything".
async function targetsFromLocalEntities(tenantDir: string): Promise<WatchTarget[]> {
  const names = await localEntityNames(tenantDir);
  assert(
    names.length > 0,
    "Nothing local to watch - no entity directories exist yet for this tenant."
  );
  return names.map((name) => ({ entity: requireEntity(name) }));
}

// One WatchTarget per distinct entity - --file can name several files under the same entity, so
// their fileNames are merged into a single target rather than one target (and one fs.watch) per
// file.
export function targetsFromFiles(
  tenantsRoot: string,
  filePaths: string[]
): WatchTarget[] {
  const byEntity = new Map<string, WatchTarget>();

  for (const filePath of filePaths) {
    const { entityName, baseFileName } = resolveFileTarget(
      resolve(filePath),
      tenantsRoot
    );
    const entity = requireEntity(entityName);
    const existing = byEntity.get(entity.name);
    if (existing) {
      existing.fileNames?.add(baseFileName);
    } else {
      byEntity.set(entity.name, { entity, fileNames: new Set([baseFileName]) });
    }
  }

  return [...byEntity.values()];
}

async function promptForTargets(
  tenantDir: string,
  prompts: PromptSession
): Promise<WatchTarget[]> {
  const mode = await prompts.select<"file" | "entity" | "all">(
    "What do you want to watch?",
    [
      { label: "A specific entity", value: "file" },
      { label: "A specific entity type", value: "entity" },
      { label: "Everything already here locally", value: "all" },
    ]
  );

  if (mode === "all") {
    return targetsFromLocalEntities(tenantDir);
  }

  if (mode === "entity") {
    const entity = await prompts.select(
      "Which entity type?",
      sortEntitiesByDisplayName(ENTITY_REGISTRY).map((e) => ({
        label: entityLabel(e),
        value: e,
      }))
    );
    return [{ entity }];
  }

  // mode === "file"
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
  const fileNames = await localFileNames(tenantDir, entity);
  assert(fileNames.length > 0, `No local entities exist yet for "${entityName}".`);
  const baseFileName = await prompts.select(
    "Which entity?",
    fileNames.map((name) => ({ label: name, value: name }))
  );
  return [{ entity, fileNames: new Set([baseFileName]) }];
}

export interface WatchTargetOptions {
  file?: string[];
  entity?: string[];
  all?: boolean;
}

// Resolves what watch should set up an fs.watch for: explicit --file paths (grouped by entity),
// explicit --entity names, --all (every entity type with an existing local directory), or an
// interactive pick when none of those flags were given.
export async function resolveWatchTargets(
  tenantsRoot: string,
  tenantDir: string,
  options: WatchTargetOptions,
  prompts: PromptSession
): Promise<WatchTarget[]> {
  const modesGiven = [options.file, options.entity, options.all || null].filter(
    (value) => value && (!Array.isArray(value) || value.length > 0)
  ).length;
  assert(modesGiven <= 1, "Pass only one of --file, --entity, or --all.");

  if (options.file && options.file.length > 0) {
    return targetsFromFiles(tenantsRoot, options.file);
  }

  if (options.entity && options.entity.length > 0) {
    return options.entity.map((name) => ({ entity: requireEntity(name) }));
  }

  if (options.all) {
    return targetsFromLocalEntities(tenantDir);
  }

  return promptForTargets(tenantDir, prompts);
}
