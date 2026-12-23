import { strict as assert } from "node:assert";
import {
  ManagementApiError,
  readAllTenantEnvValues,
} from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "./entityRegistry.js";
import { remaskPlaceholders, resolvePlaceholders } from "./keywordPlaceholders.js";
import {
  localFileNames,
  readEntityRecord,
  writeEntityRecord,
} from "./localEntityFiles.js";
import { resolveCrossReferences } from "./resolveCrossReferences.js";
import { restoreSecretsValues } from "./secretsMerge.js";

// A single-file push/import's result - `published` is entity.publishAfterWrite's own raw response
// (e.g. action-modules' publishVersion receipt), surfaced so a caller can react to it (see
// reconcileModuleVersion.ts) without pushEntity.ts itself needing to know what any entity's
// publish response looks like.
export interface WriteResult {
  filePath: string;
  published?: Record<string, unknown>;
}

function requireIdentifier(
  entity: EntityDefinition,
  baseFileName: string,
  record: Record<string, unknown>
): string {
  const id = record[entity.identifierField as string];
  assert(
    typeof id === "string",
    `"${entity.name}/${baseFileName}.json" is missing "${entity.identifierField}" - ` +
      `it's a new record, so use import to create it, not push.`
  );
  return id;
}

// Re-fetches the record fresh via entity.get() and re-merges local secrets[].value back in, same
// as the main hasSecrets handling below - used once publishing has actually happened (or been
// attempted) so what's written to disk is the real current state, not a pre-publish snapshot.
async function fetchLatestRecord(
  api: Auth0ManagementApiClient,
  entity: EntityDefinition,
  id: string,
  resolved: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const latest = await entity.get(api, id);
  return entity.hasSecrets ? restoreSecretsValues(resolved, latest) : latest;
}

// Calls entity.publishAfterWrite (if defined) and settles what actually gets written to disk
// afterward:
//  - no publishAfterWrite, or it returns undefined (nothing to publish): `fallback` as-is -
//    whatever create()/update() already returned.
//  - it returns a receipt (something was actually published - a deploy, a module version): that
//    record is now stale - fields like an action's `all_changes_deployed`/`status` only reach
//    their real post-publish values once publishing actually completes, not at update()/create()
//    time. Re-fetch via entity.get() so what's written is the real current state.
//  - it throws (the publish itself failed - e.g. a deploy whose build never finished within
//    deploy()'s own retry budget): the create/update call before it still landed on the tenant, so
//    re-fetch and write that real state too, rather than leaving local config stale or silently
//    wrong - then re-throw so the caller still learns the publish failed. If the recovery re-fetch
//    itself fails, skip the write rather than masking the original error with a new one.
async function settleAfterPublish(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  id: string,
  resolved: Record<string, unknown>,
  values: Map<string, string>,
  fallback: Record<string, unknown>,
  isImport: boolean
): Promise<WriteResult> {
  let published: Record<string, unknown> | undefined;
  let finalRecord = fallback;
  try {
    published = await entity.publishAfterWrite?.(api, id, resolved, { isImport });
    if (published) finalRecord = await fetchLatestRecord(api, entity, id, resolved);
  } catch (err) {
    const recovered = await fetchLatestRecord(api, entity, id, resolved).catch(
      () => undefined
    );
    if (recovered) {
      await writeEntityRecord(
        tenantDir,
        entity,
        remaskPlaceholders(recovered, values),
        baseFileName
      );
    }
    throw err;
  }
  const filePath = await writeEntityRecord(
    tenantDir,
    entity,
    remaskPlaceholders(finalRecord, values),
    baseFileName
  );
  return { filePath, published };
}

// Whether this local record already represents something live on the tenant - true for a
// singleton (it always exists, there's nothing to ever "import") or a collection record that
// already has its identifierField; false only for a collection record with no identifier yet,
// what `import` is for. Exported for watch.ts's own "import or push" branch, which needs the
// exact same check.
export function isExistingRecord(
  entity: EntityDefinition,
  record: Record<string, unknown>
): boolean {
  if (entity.isSingleton) return true;
  return typeof record[entity.identifierField as string] === "string";
}

// Updates the one record a local file already represents - the file must already have an
// identifierField (a brand-new file doesn't yet, and needs import instead), unless it's a
// singleton, which has no identifier at all and is always updated, never imported. Any ##NAME##
// keyword placeholder (see keywordPlaceholders.ts) is resolved from this tenant's own .env right
// before the update call, and whatever the API hands back is re-masked before it's written to
// disk - so a real secret value is only ever in memory, never in the local file or in process.env
// beyond what loadTenantEnvFile already put there. entity.beforeUpdate, when defined, gets one
// more look at the resolved record right before the update call itself - the local file written
// back afterward still reflects whatever the API actually returned, not this transformed body,
// except when entity.publishAfterWrite fires (see settleAfterPublish above) - then it reflects a
// fresh re-fetch instead of update()'s own pre-publish response, whether publishing succeeded or
// not.
export async function pushSingleFile(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<WriteResult> {
  const record = await readEntityRecord(tenantDir, entity, baseFileName);
  const id = entity.isSingleton ? "" : requireIdentifier(entity, baseFileName, record);
  const env = await readAllTenantEnvValues(tenantDir);
  const { resolved, values } = resolvePlaceholders(
    record,
    env,
    `${entity.name}/${baseFileName}`
  );
  const withEntityReferences = entity.resolveReferences
    ? await entity.resolveReferences(api, resolved)
    : resolved;
  const withReferences = await resolveCrossReferences(api, withEntityReferences);
  const toUpdate = entity.beforeUpdate
    ? entity.beforeUpdate(tenantDir, withReferences)
    : withReferences;
  assert(entity.update, `"${entity.name}" doesn't support push yet - pull-only for now.`);
  const updated = await entity.update(api, id, toUpdate);
  const fallback = entity.hasSecrets ? restoreSecretsValues(resolved, updated) : updated;
  return settleAfterPublish(
    api,
    tenantDir,
    entity,
    baseFileName,
    id,
    resolved,
    values,
    fallback,
    false
  );
}

// Updates every local file for this entity that already has an identifierField - a new (not yet
// imported) file is left alone and reported separately rather than erroring the whole run, since
// it's expected that a tenant's local config has a mix of both at any given time. Likewise, a 404
// (the local file's record is gone from the tenant) is collected into staleFiles instead of
// aborting the rest of the batch - this module stays prompt-free (see pushSingleFile), so it's the
// caller's call whether/how to confirm deleting those, same as it decides what to do with
// newFiles.
export async function pushEntity(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition
): Promise<{
  pushed: string[];
  newFiles: string[];
  staleFiles: string[];
  published: { baseFileName: string; response: Record<string, unknown> }[];
}> {
  const baseFileNames = await localFileNames(tenantDir, entity);
  const pushed: string[] = [];
  const newFiles: string[] = [];
  const staleFiles: string[] = [];
  const published: { baseFileName: string; response: Record<string, unknown> }[] = [];

  for (const baseFileName of baseFileNames) {
    const record = await readEntityRecord(tenantDir, entity, baseFileName);
    if (!isExistingRecord(entity, record)) {
      newFiles.push(baseFileName);
      continue;
    }
    try {
      const result = await pushSingleFile(api, tenantDir, entity, baseFileName);
      pushed.push(result.filePath);
      if (result.published) published.push({ baseFileName, response: result.published });
    } catch (err) {
      if (err instanceof ManagementApiError && err.status === 404) {
        staleFiles.push(baseFileName);
        continue;
      }
      throw err;
    }
  }

  return { pushed, newFiles, staleFiles, published };
}

// Which local files for this entity don't have an identifierField yet - what `import` offers to
// create, and what push --all/--entity skips over and reports instead of erroring on. A singleton
// is never "new" (see isExistingRecord), so this always returns empty for one without even
// reading its one file.
export async function findNewLocalFiles(
  tenantDir: string,
  entity: EntityDefinition
): Promise<string[]> {
  if (entity.isSingleton) return [];

  const baseFileNames = await localFileNames(tenantDir, entity);
  const newFiles: string[] = [];
  for (const baseFileName of baseFileNames) {
    const record = await readEntityRecord(tenantDir, entity, baseFileName);
    if (!isExistingRecord(entity, record)) newFiles.push(baseFileName);
  }
  return newFiles;
}

// Creates the one record a local file represents - the file must NOT already have an
// identifierField (an existing record needs push instead, not import). When the entity defines
// afterCreate (e.g. clients patching in callback/logout/origin URLs), the created record is
// redeployed with those applied before anything is written locally, so the file on disk always
// matches what's live on the tenant. Never valid for a singleton - it always exists, so there's
// nothing to import (findNewLocalFiles already guarantees this is never reached for one via
// importAllNewFiles, but a direct call is still asserted against for a clear error).

export async function importSingleFile(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<WriteResult> {
  assert(
    !entity.isSingleton,
    `"${entity.name}" is a singleton - it always exists, there's nothing to import.`
  );
  const record = await readEntityRecord(tenantDir, entity, baseFileName);
  assert(
    !isExistingRecord(entity, record),
    `"${entity.name}/${baseFileName}.json" already has "${entity.identifierField}" - it's an ` +
      `existing record, so use push to update it, not import.`
  );
  const env = await readAllTenantEnvValues(tenantDir);
  const { resolved, values } = resolvePlaceholders(
    record,
    env,
    `${entity.name}/${baseFileName}`
  );
  const withEntityReferences = entity.resolveReferences
    ? await entity.resolveReferences(api, resolved)
    : resolved;
  const withReferences = await resolveCrossReferences(api, withEntityReferences);
  // Guaranteed defined - only a singleton lacks create, and that's already ruled out above.
  const created = await entity.create!(api, withReferences);
  const withCreatedSecrets = entity.hasSecrets
    ? restoreSecretsValues(resolved, created)
    : created;

  if (!entity.afterCreate) {
    const id = withCreatedSecrets[entity.identifierField as string] as string;
    return settleAfterPublish(
      api,
      tenantDir,
      entity,
      baseFileName,
      id,
      resolved,
      values,
      withCreatedSecrets,
      true
    );
  }

  const withExtras = entity.afterCreate(withCreatedSecrets);
  const id = withCreatedSecrets[entity.identifierField as string] as string;
  assert(entity.update, `"${entity.name}" doesn't support push yet - pull-only for now.`);
  const deployed = await entity.update(api, id, withExtras);
  const withDeployedSecrets = entity.hasSecrets
    ? restoreSecretsValues(resolved, deployed)
    : deployed;
  return settleAfterPublish(
    api,
    tenantDir,
    entity,
    baseFileName,
    id,
    resolved,
    values,
    withDeployedSecrets,
    true
  );
}

// Imports every new local file for this entity, one at a time (not in parallel) - each creation
// has to be read back and written to disk before the next one starts, both because that's the
// only way a create's own result is ever seen and because two new records are never assumed to
// be independent of each other.
export async function importAllNewFiles(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition
): Promise<{
  created: string[];
  published: { baseFileName: string; response: Record<string, unknown> }[];
}> {
  const newFiles = await findNewLocalFiles(tenantDir, entity);
  const created: string[] = [];
  const published: { baseFileName: string; response: Record<string, unknown> }[] = [];
  for (const baseFileName of newFiles) {
    const result = await importSingleFile(api, tenantDir, entity, baseFileName);
    created.push(result.filePath);
    if (result.published) published.push({ baseFileName, response: result.published });
  }
  return { created, published };
}
