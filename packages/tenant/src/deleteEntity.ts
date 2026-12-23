import { strict as assert } from "node:assert";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import {
  findEntityDefinition,
  type Auth0ManagementApiClient,
  type EntityDefinition,
} from "./entityRegistry.js";
import { findNestedKeyValues } from "./findNestedKeyValues.js";
import {
  localFileNames,
  localRecordsById,
  readEntityRecord,
  removeLocalRecord,
} from "./localEntityFiles.js";
import {
  unbindActionFromTrigger,
  unbindActionFromTriggers,
} from "./reconcileTriggerBindings.js";

export interface OrphanedRemoteRecord {
  id: string;
  // Built from entity.fileName(record), same as a local file's own name would be - there's no
  // local file for one of these, so this is the only human-readable label available for it.
  label: string;
  // The full live record list() returned it as - kept generic (not event-streams-specific) even
  // though deleteEventStreamDestinationAction is its only reader today, same spirit as
  // CreatedRecord elsewhere in this project. Needed there specifically because an event stream's
  // own `destination` is only ever available before it's deleted, never after.
  record: Record<string, unknown>;
}

// Whether this entity can be removed from the tenant at all - a real delete() (most entities,
// including the rare singleton with one of its own - email-provider, phone-provider,
// branding-ulp) or deleteByBlanking (prompts-partials, which has no DELETE endpoint - see
// entityRegistry.ts's own comment on that field). An entity with neither has nothing `delete` can
// ever do remotely - no exception for a singleton otherwise (settings, pages): without a real
// delete(), its one local file is just a snapshot the next pull regenerates unchanged, so
// "deleting" it locally would be pure illusion, not a real action (confirmed with the user,
// 2026-12-16). Used to exclude these from every delete mode - the orphan-scan modes
// (--entity/--all) and, via commands/delete.ts's own check, --file/the interactive file picker
// too (mfa, branding, triggers, prompts-text, settings, pages).
export function canDeleteEntity(entity: EntityDefinition): boolean {
  return Boolean(entity.delete || entity.deleteByBlanking);
}

// The actual function to call to remove this entity's record from the tenant - delete() when
// there is one, deleteByBlanking otherwise. Only ever called where canDeleteEntity(entity) is
// already known to be true (planRemoteDeletion's own callers, and deleteSingleFile's own guard),
// so the assert here is a second line of defense, not the primary one.
function resolveDeleteFn(
  entity: EntityDefinition
): (api: Auth0ManagementApiClient, id: string) => Promise<void> {
  const fn = entity.delete ?? entity.deleteByBlanking;
  assert(fn, `"${entity.name}" has no way to remove a record from the tenant.`);
  return fn;
}

export interface RemoteDeletionPlan {
  // Live records with no local file representing them at all - the `delete` command's actual
  // delete targets.
  orphanedRemoteRecords: OrphanedRemoteRecord[];
  // Local files whose id isn't live either (already gone from the tenant, or never pushed) -
  // reported only; nothing here writes to or deletes a local file, since that's a different
  // problem than the one this command solves.
  localOnlyFileNames: string[];
}

// Diffs a tenant's live records against what's local - the mirror image of pullEntity's own
// remote-vs-local diff. pullEntity's staleFiles are local files with no live record (handled by
// confirmAndRemoveMissingRecord); this is the other direction, live records with no local file.
// Never meaningful for a singleton - there's no "list" of records to diff against (it's always
// exactly one, always live) - delete.ts filters singleton entities out of --all/the interactive
// "all" sweep before this is ever called, and refuses an explicit --entity naming one; this assert
// is a second line of defense, not the primary one.
export async function planRemoteDeletion(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition
): Promise<RemoteDeletionPlan> {
  assert(
    !entity.isSingleton,
    `"${entity.name}" is a singleton - there are no orphaned records to scan for.`
  );
  const records = await entity.list!(api);
  const identifierField = entity.identifierField as string;
  const localIds = await localRecordsById(tenantDir, entity);

  const orphanedRemoteRecords: OrphanedRemoteRecord[] = [];
  const remoteIds = new Set<string>();
  for (const record of records) {
    const id = record[identifierField];
    if (typeof id !== "string") continue;
    remoteIds.add(id);
    if (!localIds.has(id)) {
      orphanedRemoteRecords.push({ id, label: entity.fileName(record), record });
    }
  }

  const localOnlyFileNames = [...localIds.entries()]
    .filter(([id]) => !remoteIds.has(id))
    .map(([, baseFileName]) => baseFileName);

  return { orphanedRemoteRecords, localOnlyFileNames };
}

// The Management API refuses to hard-delete an action still bound to a trigger - a no-op for
// every other entity, since trigger bindings only ever point at actions. Unbinding first (rather
// than catching the resulting error) also means an action bound to several triggers deletes
// cleanly in one pass, same as deleting it by hand in the dashboard requires doing manually.
async function unbindIfAction(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  id: string
): Promise<void> {
  if (entity.name !== "actions") return;
  await unbindActionFromTriggers(api, tenantDir, id);
}

// The Management API would happily delete a vault connection a flow's own actions[] still
// references by id, silently orphaning that reference (nothing re-validates an already-pushed
// flow's content afterward) - a no-op for every other entity, since only "flow-vault-connections"
// has this shape of constraint today. Scans every local flow file's actions[] for a connection_id
// matching this id, at whatever nesting depth that action type happens to put it (see
// management-api/flows/README.md's own note on why this project doesn't resolve these to names -
// an id is exactly what's stored locally, so comparing by id is also exactly right).
async function assertNoFlowReferencesConnection(
  tenantDir: string,
  entity: EntityDefinition,
  id: string
): Promise<void> {
  if (entity.name !== "flow-vault-connections") return;

  const flowsEntity = findEntityDefinition("flows");
  if (!flowsEntity) return; // "flows" not registered yet - nothing to check against.

  const referencingFlowNames: string[] = [];
  for (const baseFileName of await localFileNames(tenantDir, flowsEntity)) {
    const flow = await readEntityRecord(tenantDir, flowsEntity, baseFileName);
    if (findNestedKeyValues(flow, "connection_id").includes(id)) {
      referencingFlowNames.push(baseFileName);
    }
  }

  assert(
    referencingFlowNames.length === 0,
    `Can't delete this vault connection - it's still referenced by ` +
      `${referencingFlowNames.length} local flow${referencingFlowNames.length === 1 ? "" : "s"}: ` +
      `${referencingFlowNames.join(", ")}. Remove the reference from each flow's actions first.`
  );
}

// The mirror image of assertNoFlowReferencesConnection, one entity higher up this project's three
// Flows-related entities (see agents/plans/021): a form's nodes can reference a flow by id
// (flow_id), so deleting a flow still referenced by a local form would silently orphan that
// reference the same way. A no-op for every other entity, since only "flows" has this constraint.
async function assertNoFormReferencesFlow(
  tenantDir: string,
  entity: EntityDefinition,
  id: string
): Promise<void> {
  if (entity.name !== "flows") return;

  const formsEntity = findEntityDefinition("forms");
  if (!formsEntity) return; // "forms" not registered yet - nothing to check against.

  const referencingFormNames: string[] = [];
  for (const baseFileName of await localFileNames(tenantDir, formsEntity)) {
    const form = await readEntityRecord(tenantDir, formsEntity, baseFileName);
    if (findNestedKeyValues(form, "flow_id").includes(id)) {
      referencingFormNames.push(baseFileName);
    }
  }

  assert(
    referencingFormNames.length === 0,
    `Can't delete this flow - it's still referenced by ` +
      `${referencingFormNames.length} local form${referencingFormNames.length === 1 ? "" : "s"}: ` +
      `${referencingFormNames.join(", ")}. Remove the reference from each form first.`
  );
}

// The action id an "event-streams" record's own `destination.configuration.action_id` points at -
// undefined for a webhook/eventbridge destination, or any entity other than "event-streams".
// Exported for commands/delete.ts's own use, both to build its confirmation message and to report
// on the cascade below.
export function eventStreamDestinationActionId(
  entity: EntityDefinition,
  record: Record<string, unknown>
): string | undefined {
  if (entity.name !== "event-streams") return undefined;
  const destination = record.destination as
    { type?: unknown; configuration?: { action_id?: unknown } } | undefined;
  if (destination?.type !== "action") return undefined;
  const actionId = destination.configuration?.action_id;
  return typeof actionId === "string" ? actionId : undefined;
}

// Every local event-streams file's own destination action id, keyed by that id -> the event
// stream's own baseFileName. One of describeActionReference's two sources, just below.
export async function eventStreamActionReferences(
  tenantDir: string
): Promise<Map<string, string>> {
  const eventStreamsEntity = findEntityDefinition("event-streams");
  const refs = new Map<string, string>();
  if (!eventStreamsEntity) return refs;

  for (const baseFileName of await localFileNames(tenantDir, eventStreamsEntity)) {
    const record = await readEntityRecord(tenantDir, eventStreamsEntity, baseFileName);
    const actionId = eventStreamDestinationActionId(eventStreamsEntity, record);
    if (actionId) refs.set(actionId, baseFileName);
  }
  return refs;
}

// "token-exchange-profiles" has no entityRegistry.ts entity at all (generate-only - pull/push
// doesn't support it yet, see tokenExchangeProfiles.ts's own "Returns [] unconditionally" comment),
// so this reads its raw local directory directly rather than through localFileNames/
// readEntityRecord, which both need a registered EntityDefinition. References an action by its own
// `name` (not an id - a profile has no action_id field of its own the way an event stream's
// destination does).
async function tokenExchangeProfileActionReferences(
  tenantDir: string
): Promise<Map<string, string>> {
  const profilesDir = join(tenantDir, "token-exchange-profiles");
  const refs = new Map<string, string>();
  if (!existsSync(profilesDir)) return refs;

  for (const entry of readdirSync(profilesDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    try {
      const record = JSON.parse(
        readFileSync(join(profilesDir, entry.name), "utf-8")
      ) as Record<string, unknown>;
      if (typeof record.action === "string") {
        refs.set(record.action, entry.name.slice(0, -".json".length));
      }
    } catch {
      continue; // not valid JSON - not a record we can check, same as localRecordsById's own
      // defensive handling of an unreadable file.
    }
  }
  return refs;
}

// Every reason a local Action can't be deleted directly, in one place: it's still referenced -by
// id, from an event stream's own `destination`, or by name, from a token-exchange-profiles file's
// own `action` field - from another entity whose trigger binding this project's generic per-action
// unbind deliberately skips (EXCLUDED_TRIGGER_IDS covers both "event-stream" and
// "custom-token-exchange", for the same reason - see that const's own comment). Each reason string
// already names what to do about it, since only the event-stream case has a cascade this tool can
// run (deleteEventStreamDestinationAction) - a token-exchange-profiles reference has to be cleared
// by hand, there being no entity here to delete it through at all. Returns undefined when nothing
// references this action. Exported for commands/delete.ts's own "actions" file picker
// (visibleFileNames), which hides every referenced action from its list with this same reason,
// rather than let a pick end in the assert below.
export async function describeActionReference(
  tenantDir: string,
  record: Record<string, unknown>
): Promise<string | undefined> {
  const id = record.id;
  if (typeof id === "string") {
    const eventStreamName = (await eventStreamActionReferences(tenantDir)).get(id);
    if (eventStreamName) {
      return `referenced by event stream "${eventStreamName}"`;
    }
  }

  const name = record.name;
  if (typeof name === "string") {
    const profileName = (await tokenExchangeProfileActionReferences(tenantDir)).get(name);
    if (profileName) {
      return `referenced by token exchange "${profileName}"`;
    }
  }

  return undefined;
}

// The Management API would happily delete an Action still referenced this way, leaving the
// referencing record pointing at a dead action forever after - a no-op for every other entity,
// since only "actions" can be referenced like this. commands/delete.ts's own interactive file
// picker already hides every one of these from its "actions" list entirely (with its own info line
// - see describeActionReference's own comment), so this assert is a defensive backstop for --file
// and the orphan-sweep paths, not the primary UX (confirmed with the user 2026-12-23).
async function assertActionNotReferenced(
  tenantDir: string,
  entity: EntityDefinition,
  record: Record<string, unknown>
): Promise<void> {
  if (entity.name !== "actions") return;

  const reason = await describeActionReference(tenantDir, record);
  assert(!reason, `Can't delete this action - it's ${reason}.`);
}

// Deletes every given remote record, one at a time - not in parallel, since each is its own
// irreversible side effect, same reasoning as importAllNewFiles. A 404 (already gone - e.g.
// deleted by someone else between planning this and running it) is swallowed rather than erroring
// the rest of the batch, same as pushEntity's staleFiles handling of a vanished record. `records`
// only ever comes from planRemoteDeletion, which already refuses a singleton and (via
// commands/delete.ts's own canDeleteEntity filtering before this is ever reached) an entity with
// neither delete nor deleteByBlanking - resolveDeleteFn is guaranteed to find one here.
export async function deleteRemoteRecords(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  records: OrphanedRemoteRecord[]
): Promise<string[]> {
  const remove = resolveDeleteFn(entity);
  const deletedIds: string[] = [];
  for (const { id, record } of records) {
    await unbindIfAction(api, tenantDir, entity, id);
    await assertNoFlowReferencesConnection(tenantDir, entity, id);
    await assertNoFormReferencesFlow(tenantDir, entity, id);
    await assertActionNotReferenced(tenantDir, entity, record);
    try {
      await remove(api, id);
    } catch (err) {
      if (!(err instanceof ManagementApiError && err.status === 404)) throw err;
    }
    deletedIds.push(id);
  }
  return deletedIds;
}

// Deletes the one record a local file represents, both remotely and locally. A local file with no
// identifierField yet (never pushed) has nothing to delete remotely, so only its local file is
// removed. A 404 on the remote delete (already gone) is swallowed rather than blocking the local
// removal that was actually asked for. A singleton has no identifierField, so canDeleteRemotely
// checks its own delete() directly instead - true only for the rare singleton with a real one
// (email-provider, phone-provider, branding-ulp; confirmed with the user 2026-12-16) -
// deleteByBlanking doesn't apply to a singleton at all (pushing blank content is already just a
// normal push; there's no separate "blank" concept a delete needs to reach for). Every entity
// without canDeleteEntity, singleton or not (settings, pages, mfa, branding, triggers,
// prompts-text), would fall into the local-file-only branch below, but commands/delete.ts's own
// canDeleteEntity check keeps this function from ever being reached for one of those at all -
// "deleting" a file that just reappears unchanged on the next pull isn't a real action, so it
// isn't offered (confirmed with the user, 2026-12-16). This function still handles that case
// defensively if ever called directly with one.
export async function deleteSingleFile(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<void> {
  const record = await readEntityRecord(tenantDir, entity, baseFileName);
  const id = entity.isSingleton ? undefined : record[entity.identifierField as string];
  const canDeleteRemotely = entity.isSingleton
    ? Boolean(entity.delete)
    : typeof id === "string" && canDeleteEntity(entity);

  if (canDeleteRemotely) {
    // Safe: canDeleteRemotely's own non-singleton branch already checked `typeof id ===
    // "string"` above - TS just doesn't carry that narrowing through the ternary.
    const remoteId = entity.isSingleton ? "" : (id as string);
    await unbindIfAction(api, tenantDir, entity, remoteId);
    await assertNoFlowReferencesConnection(tenantDir, entity, remoteId);
    await assertNoFormReferencesFlow(tenantDir, entity, remoteId);
    await assertActionNotReferenced(tenantDir, entity, record);
    try {
      await resolveDeleteFn(entity)(api, remoteId);
    } catch (err) {
      if (!(err instanceof ManagementApiError && err.status === 404)) throw err;
    }
  }
  await removeLocalRecord(tenantDir, entity, baseFileName);
}

// After an event stream with an `action` destination is deleted, its backing Action is unbound
// from the "event-stream" trigger (via unbindActionFromTrigger directly, since
// unbindActionFromTriggers' own generic per-action scan skips that trigger on purpose - see
// EXCLUDED_TRIGGER_IDS' own comment) and then deleted outright too, not just unbound and left
// around (confirmed with the user 2026-12-23: it only ever existed for this one event stream, so
// deleting the event stream should get rid of it for good - commands/delete.ts's own confirmation
// prompt is what's expected to have already told the user this was coming; this function itself
// never asks). Deletes through the action's own local file when one still represents it locally
// (the common case), or straight off the live tenant if it's since become orphaned (no local file,
// but still live and still referenced). A no-op, returning undefined, for every other entity,
// destination type, or an event stream with no `action` destination at all. `record` has to be the
// event stream's own pre-deletion content - once it's actually deleted there's no `destination` to
// read back.
export async function deleteEventStreamDestinationAction(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  entity: EntityDefinition,
  record: Record<string, unknown>
): Promise<string | undefined> {
  const actionId = eventStreamDestinationActionId(entity, record);
  if (!actionId) return undefined;

  await unbindActionFromTrigger(api, tenantDir, "event-stream", actionId);

  const actionsEntity = findEntityDefinition("actions");
  assert(actionsEntity, 'No "actions" entity registered.');

  const localActionIds = await localRecordsById(tenantDir, actionsEntity);
  const baseFileName = localActionIds.get(actionId);
  if (baseFileName) {
    await deleteSingleFile(api, tenantDir, actionsEntity, baseFileName);
    return baseFileName;
  }

  // Orphaned - still live, but no local file left to delete it through.
  try {
    await resolveDeleteFn(actionsEntity)(api, actionId);
  } catch (err) {
    if (!(err instanceof ManagementApiError && err.status === 404)) throw err;
  }
  return actionId;
}
