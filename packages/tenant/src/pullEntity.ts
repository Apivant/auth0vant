import { strict as assert } from "node:assert";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "./entityRegistry.js";
import { resolveKeepUpdatedAt } from "./keepUpdatedAtConfig.js";
import {
  localFileNames,
  localRecordsById,
  readEntityRecord,
  writeEntityRecord,
} from "./localEntityFiles.js";

// Stripped by default (see keepUpdatedAtConfig.ts) - a record's "updated_at" bumps on every
// round-trip through the API regardless of whether anything meaningful changed, so left in it's
// just unrelated noise in a pull's PR diff.
function omitUpdatedAt(
  tenantDir: string,
  record: Record<string, unknown>
): Record<string, unknown> {
  if (resolveKeepUpdatedAt(tenantDir) || !("updated_at" in record)) return record;
  const { updated_at: _updatedAt, ...rest } = record;
  return rest;
}

// Writes one file per record currently in the tenant - an existing record keeps its current
// filename regardless of what its own content (e.g. name) now says, via the id-to-filename map
// built up front. A local file whose id isn't in this list at all (the record was deleted from
// the tenant) is never removed here, only collected into staleFiles - same split as pushEntity,
// and for the same reason: this module stays prompt-free, so it's the caller's call whether/how
// to confirm deleting those.
//
// A singleton (identifierField/list both absent) has exactly one record, exactly one file - no
// id-matching needed to figure out which file a record belongs to. But unlike a tenant-wide
// setting that's always configured, some singletons (branding-ulp) simply don't
// exist yet on a tenant that's never set one - a 404 means that, not an error. Nothing to pull in
// that case; an existing local file from before it was removed on the tenant is collected into
// staleFiles instead, same treatment a disappeared collection record gets.
export async function pullEntity(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition
): Promise<{ pulled: string[]; staleFiles: string[] }> {
  if (entity.isSingleton) {
    try {
      const record = await entity.get(api, "");
      return {
        pulled: [
          await writeEntityRecord(tenantDir, entity, omitUpdatedAt(tenantDir, record)),
        ],
        staleFiles: [],
      };
    } catch (err) {
      if (!(err instanceof ManagementApiError) || err.status !== 404) throw err;
      return { pulled: [], staleFiles: await localFileNames(tenantDir, entity) };
    }
  }

  const records = await entity.list!(api);
  const identifierField = entity.identifierField as string;
  const existingBaseFileNames = await localRecordsById(tenantDir, entity);
  const pulled: string[] = [];
  for (const record of records) {
    const id = record[identifierField];
    const previousBaseFileName =
      typeof id === "string" ? existingBaseFileNames.get(id) : undefined;
    pulled.push(
      await writeEntityRecord(
        tenantDir,
        entity,
        omitUpdatedAt(tenantDir, record),
        previousBaseFileName
      )
    );
  }

  const remoteIds = new Set(
    records
      .map((record) => record[identifierField])
      .filter((id): id is string => typeof id === "string")
  );

  const staleFiles: string[] = [];
  for (const baseFileName of await localFileNames(tenantDir, entity)) {
    // A local record the write loop above didn't touch (no remote record maps to it, by id or by
    // fileName) and that we also can't read - missing/malformed metadata.json, e.g. a directory
    // hand-copied in without one - can't be identified at all, so there's no "did its id survive
    // on the tenant" question to ask. Treated the same as a confirmed-gone id: let the caller's
    // confirmAndRemoveMissingRecord offer to delete it, rather than throwing here.
    let record: Record<string, unknown>;
    try {
      record = await readEntityRecord(tenantDir, entity, baseFileName);
    } catch {
      staleFiles.push(baseFileName);
      continue;
    }
    const id = record[identifierField];
    if (typeof id === "string" && !remoteIds.has(id)) {
      staleFiles.push(baseFileName);
    }
  }

  return { pulled, staleFiles };
}

// Re-fetches just the one record a local file already represents, identified by whatever that
// file currently has saved under the entity's identifierField - then overwrites it in place.
// Stays at the same filename regardless of what the record's own content (e.g. name) now says.
// For a singleton, there's no identifier to look up by - it's always the same one record.
export async function pullSingleFile(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<string> {
  if (entity.isSingleton) {
    const record = await entity.get(api, "");
    return writeEntityRecord(
      tenantDir,
      entity,
      omitUpdatedAt(tenantDir, record),
      baseFileName
    );
  }

  const existing = await readEntityRecord(tenantDir, entity, baseFileName);
  const id = existing[entity.identifierField as string];
  assert(
    typeof id === "string",
    `"${tenantDir}/${entity.name}/${baseFileName}.json" is missing "${entity.identifierField}"`
  );

  const record = await entity.get(api, id);
  return writeEntityRecord(
    tenantDir,
    entity,
    omitUpdatedAt(tenantDir, record),
    baseFileName
  );
}
