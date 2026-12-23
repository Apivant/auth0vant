import { strict as assert } from "node:assert";
import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type {
  TriggerBinding,
  TriggerBindingRef,
} from "auth0vant/packages/core/src/management-api/triggers/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { EXCLUDED_TRIGGER_IDS } from "./reconcileTriggerBindings.js";

function assertIncludedTriggerId(id: string): void {
  assert(!EXCLUDED_TRIGGER_IDS.includes(id), `"${id}" is not a "triggers" entity id.`);
}

// A binding straight off the live API carries a lot this local file doesn't need: its own
// `trigger_id` (redundant - the file that holds it is already named after that trigger) and
// `created_at`/`updated_at` (binding history nothing reads back), plus an embedded `action` that's
// the action's *entire* record - code, current_version/deployed_version build history,
// dependencies, modules, status, etc. - when the real action record already lives in its own
// actions/<name>/metadata.json. Trimmed down to just what a human needs to recognize the binding
// (its own `id`, `display_name`, and the action's `id`/`name`) *and* what toTriggerBindingRef below
// still needs to push it: `id` is what lets an existing binding be re-specified unchanged by
// `binding_id` rather than re-bound fresh by `action.id` (that fallback path is meant for a
// genuinely new, hand-added entry - dropping `id` here would push every *existing* binding through
// it instead), and `display_name` is sent to the API as-is on every push, so dropping it would
// blank every binding's display name out. Used both after a pull (fetchTriggerRecord) and after a
// push (updateTriggerRecord) - either one would otherwise write the untrimmed shape straight back
// to disk. Exported for reconcileTriggerBindings.ts's own reconcileActionTriggerBindings, which
// calls api.triggers.updateBindings directly (not through updateTriggerRecord - it has no local
// record's own bindings array to convert from) but still needs to write the same trimmed shape
// back to tenants/<tenant>/triggers/<id>.json afterward, so that file doesn't go stale the moment
// a binding is added outside of an explicit push/pull of the "triggers" entity.
export function trimBinding(binding: TriggerBinding): TriggerBinding {
  return {
    id: binding.id,
    display_name: binding.display_name,
    action: binding.action && { id: binding.action.id, name: binding.action.name },
  };
}

// One record per trigger id, synthetic the same way mfaEntity.ts's records are - a trigger has no
// id of its own in the sense entityRegistry.ts needs, just a fixed `trigger_id` the Management API
// assigns (post-login, pre-user-registration, ...). `bindings` is what `api.triggers.listBindings()`
// returns, with each entry trimmed down (see trimBinding) - array order is still the trigger's live
// execution order.
async function fetchTriggerRecord(
  api: Auth0ManagementApiClient,
  triggerId: string
): Promise<Record<string, unknown>> {
  const bindings = await api.triggers.listBindings(triggerId);
  return { trigger_id: triggerId, bindings: bindings.map(trimBinding) };
}

// One record per trigger id the Management API currently supports, minus EXCLUDED_TRIGGER_IDS -
// always written, even when `bindings` is empty, so every trigger a tenant could bind an action to
// has a local file. These are independent GET calls with no relationship to each other, but
// bounded to DEFAULT_CONCURRENCY_LIMIT at a time rather than all at once - see concurrency.ts's
// own comment on why an unbounded burst is worse than it sounds.
export async function listTriggerRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const triggers = await api.triggers.listTriggers();
  const triggerIds = triggers
    .map((trigger) => trigger.id)
    .filter((id) => !EXCLUDED_TRIGGER_IDS.includes(id));

  return mapWithConcurrency(triggerIds, DEFAULT_CONCURRENCY_LIMIT, (triggerId) =>
    fetchTriggerRecord(api, triggerId)
  );
}

// Re-fetches just the one trigger a local file already represents - pullSingleFile's "refresh one
// file" path.
export async function getTriggerRecord(
  api: Auth0ManagementApiClient,
  triggerId: string
): Promise<Record<string, unknown>> {
  assertIncludedTriggerId(triggerId);
  return fetchTriggerRecord(api, triggerId);
}

// Converts a local record's (possibly reordered/edited/trimmed) `bindings` array into the refs
// `api.triggers.updateBindings` needs. A binding that still carries its original `id` is
// re-specified unchanged by that `binding_id` - same approach reconcileTriggerBindings.ts already
// uses for a binding it isn't touching - so reordering/keeping entries round-trips every field
// without this code needing to know what any of them mean. An entry with no `id` (hand-added
// locally) is instead specified by its `action.id`, binding that action fresh.
function toTriggerBindingRef(binding: TriggerBinding): TriggerBindingRef {
  if (typeof binding.id === "string") {
    return {
      ref: { type: "binding_id", value: binding.id },
      display_name: binding.display_name,
    };
  }

  const actionId = binding.action?.id;
  assert(
    typeof actionId === "string",
    'A "triggers" binding needs either its own "id" or an "action.id".'
  );
  return {
    ref: { type: "action_id", value: actionId },
    display_name: binding.display_name,
  };
}

// Replaces the trigger's entire live bindings list with what the local record now says - this is
// the only way this project reorders or removes a binding (reconcileTriggerBindings.ts's own
// auto-bind is additive-only and never touches this). Returns the response re-wrapped the same way
// pull does, trimmed the same way (see trimBinding) - so the file written afterward reflects
// exactly what's now live (fresh binding ids, etc.) without reintroducing the untrimmed shape
// pull already strips out - same "fetch the real result back" pattern pushEntity.ts relies on for
// every other entity.
export async function updateTriggerRecord(
  api: Auth0ManagementApiClient,
  triggerId: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  assertIncludedTriggerId(triggerId);
  // body.bindings is whatever the local file currently has saved under that key - it's typed as
  // unknown (body is a generic local record), but every entity's update() receives the whole local
  // record this way (see entityRegistry.ts's own doc comment on update()) and this is the one field
  // this entity ever reads from it.
  const bindings = Array.isArray(body.bindings)
    ? (body.bindings as TriggerBinding[])
    : [];
  const refs = bindings.map(toTriggerBindingRef);
  const updated = await api.triggers.updateBindings(triggerId, refs);

  return { trigger_id: triggerId, bindings: updated.map(trimBinding) };
}
