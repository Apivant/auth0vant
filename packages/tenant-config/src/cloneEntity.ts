import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { stripFields } from "auth0vant/packages/core/src/management-api/stripFields.js";
import type { EntityDefinition } from "./entityRegistry.js";
import { findPlaceholderNames } from "./keywordPlaceholders.js";
import {
  localFileNames,
  metadataFilePath,
  readEntityRecord,
  writeEntityRecord,
} from "./localEntityFiles.js";

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function readDirNames(dir: string): Promise<string[]> {
  try {
    return await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

// A codeField entity's record normally lives at <entity>/<baseFileName>/metadata.json (see
// localEntityFiles.ts), but a source tenant pushed/pulled with the legacy auth0-deploy-cli
// instead splits it in two: a flat <entity>/<baseFileName>.json sibling holding the metadata, and
// a same-named <entity>/<baseFileName>/ directory holding only code.js - same codeField path
// convention inside the JSON either way ("./<entity>/<baseFileName>/code.js"), just not living
// next to it. Clone needs to recognize this layout on its SOURCE side so an old-format tenant
// still clones - the destination side (writeEntityRecord, via cloneSingleFile below) always
// writes the current layout regardless of which one the source used, so a clone never
// perpetuates the legacy split. Checks the real current-format path via metadataFilePath (not a
// hand-rolled duplicate of it) so this stays correct for every shape that function knows about,
// singleton included - a flattened singleton's own current-format path already happens to be the
// same flat <baseFileName>.json this function's own legacy check also looks for, so it never
// reaches a false "legacy" verdict for one.
async function isLegacyFormatSource(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<boolean> {
  if (!entity.codeField) return false;
  if (await pathExists(metadataFilePath(tenantDir, entity, baseFileName))) return false;
  return pathExists(join(tenantDir, entity.name, `${baseFileName}.json`));
}

async function readLegacyFormatRecord(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<Record<string, unknown>> {
  const codeField = entity.codeField as string;
  const metadataPath = join(tenantDir, entity.name, `${baseFileName}.json`);
  const record = JSON.parse(await readFile(metadataPath, "utf-8")) as Record<
    string,
    unknown
  >;
  if (typeof record[codeField] === "string") {
    record[codeField] = await readFile(
      join(tenantDir, record[codeField] as string),
      "utf-8"
    );
  }
  return record;
}

// Every baseFileName this entity has locally in the source tenant, including one only present in
// the legacy auth0-deploy-cli layout (see isLegacyFormatSource above) - a flat <entity>/<name>.json
// is otherwise invisible to localFileNames, which only recognizes a codeField entity's own
// directory-per-record layout. Exported for the clone command's own file-picker prompt, which
// lists a source tenant's files the same way cloneEntity (below) decides what to clone.
export async function cloneSourceFileNames(
  tenantDir: string,
  entity: EntityDefinition
): Promise<string[]> {
  const currentFormatNames = await localFileNames(tenantDir, entity);
  if (!entity.codeField) return currentFormatNames;

  const legacyNames = (await readDirNames(join(tenantDir, entity.name)))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length));

  return [...new Set([...currentFormatNames, ...legacyNames])];
}

// Reads one source record, falling back to the legacy auth0-deploy-cli layout (see
// isLegacyFormatSource above) when the current metadata.json layout isn't there.
async function readCloneSourceRecord(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<Record<string, unknown>> {
  if (await isLegacyFormatSource(tenantDir, entity, baseFileName)) {
    return readLegacyFormatRecord(tenantDir, entity, baseFileName);
  }
  return readEntityRecord(tenantDir, entity, baseFileName);
}

// Resets each named field to [] when present - values tied to the source record's own identity
// (e.g. a client's callback/logout/origin URLs) that shouldn't carry over stale into a freshly
// cloned record. A field the record never had to begin with (e.g. a non_interactive client's
// callbacks) is left alone rather than introduced.
function clearArrayFields(
  record: Record<string, unknown>,
  fields: readonly string[]
): Record<string, unknown> {
  if (fields.length === 0) return record;
  const result = { ...record };
  for (const field of fields) {
    if (field in result) result[field] = [];
  }
  return result;
}

// An Action's modules[] entries store { module_name, module_version_number? } locally (see
// packages/core/src/management-api/actions/exportFields.ts) - module_version_number counts
// published versions of that module within the SOURCE tenant, which has no bearing on the
// destination tenant's own count for a same-named module. Clone drops it entirely rather than
// carrying over a number that's likely wrong: resolveActionModuleReferences.ts already treats a
// missing module_version_number as "use the module's current latest published version," which is
// exactly what a freshly cloned module will have (confirmed with the user, 2026-12-11) - not a
// generic clearArraysOnClone entry since this clears one field inside each array entry, not the
// array itself.
function clearActionModuleVersionNumbers(
  record: Record<string, unknown>
): Record<string, unknown> {
  if (!Array.isArray(record.modules)) return record;
  return {
    ...record,
    modules: record.modules.map((reference) => {
      if (!reference || typeof reference !== "object") return reference;
      const { module_version_number: _moduleVersionNumber, ...rest } =
        reference as Record<string, unknown>;
      return rest;
    }),
  };
}

export interface ClonedFile {
  filePath: string;
  // Every ##NAME## keyword placeholder (see keywordPlaceholders.ts) found in this record, e.g. an
  // Action's secrets[].value - what the clone command stubs blank entries for in the destination
  // tenant's .env and warns about in the console, since cloning never resolves these itself.
  placeholderNames: Set<string>;
}

// Clones one record from an existing tenant's local files into a brand-new tenant directory -
// same baseFileName both sides, so a codeField entity's sidecar code.js (readEntityRecord/
// writeEntityRecord already round-trip that) lands unchanged. For an entity that supports create()
// (most of them), identifierField is stripped so the copy reads as a brand-new, never-pushed
// record (what findNewLocalFiles/importSingleFile already expect) instead of a dangling reference
// to the source tenant's own record - see cloneSingleFile's own comment on why an entity with no
// create() skips this. entity.clearArraysOnClone (when set) is reset to [] so nothing stale
// carries over either -
// every other tenant-managed field (created_at, status, etc.) is left as-is, since entity.create
// already strips those itself at import time (see e.g. buildCreateClientRequest in
// packages/core/src/management-api/clients/create-client.ts), so clone doesn't need to duplicate
// that per entity type. Any ##NAME## placeholder already in the source record (e.g. an Action's
// secret value) is copied over as-is, never resolved - clone only reports it (see ClonedFile),
// since actually resolving it is push/import's job, done right before the record is pushed.
export async function cloneSingleFile(
  sourceTenantDir: string,
  destTenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<ClonedFile> {
  const record = await readCloneSourceRecord(sourceTenantDir, entity, baseFileName);
  // An entity with no create() (a true singleton, which also has no identifierField to strip -
  // or mfa/prompts-partials, whose identifierField is a fixed, structural value like "login" or
  // "settings" rather than a server-assigned, tenant-specific one) always exists on any tenant,
  // source and destination alike - there's nothing to manufacture a "new, not yet pushed" record
  // out of, since it could never actually be created afterward. Clone copies these straight
  // across, identifier included, instead of stripping something push/import has no way to refill.
  const withoutIdentifier = entity.create
    ? stripFields(
        record,
        entity.identifierField ? [entity.identifierField] : [],
        "clone",
        "tenant-specific - cloning into a new tenant"
      )
    : record;
  const withoutArrays = clearArrayFields(
    withoutIdentifier,
    entity.clearArraysOnClone ?? []
  );
  // Scoped to "actions" by name, not a generic EntityDefinition flag - this clears one field
  // inside each modules[] entry, not a whole-array reset like clearArraysOnClone, and no other
  // entity has anything shaped like it (same precedent as push.ts's own entity.name checks for
  // one-off cross-entity concerns).
  const cleaned =
    entity.name === "actions"
      ? clearActionModuleVersionNumbers(withoutArrays)
      : withoutArrays;
  const filePath = await writeEntityRecord(destTenantDir, entity, cleaned, baseFileName);
  return { filePath, placeholderNames: findPlaceholderNames(cleaned) };
}

// Clones every local file this entity type has in the source tenant.
export async function cloneEntity(
  sourceTenantDir: string,
  destTenantDir: string,
  entity: EntityDefinition
): Promise<ClonedFile[]> {
  const cloned: ClonedFile[] = [];
  for (const baseFileName of await cloneSourceFileNames(sourceTenantDir, entity)) {
    cloned.push(
      await cloneSingleFile(sourceTenantDir, destTenantDir, entity, baseFileName)
    );
  }
  return cloned;
}
