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

// One record per trigger id, synthetic the same way mfaEntity.ts's records are - a trigger has no
// id of its own in the sense entityRegistry.ts needs, just a fixed `trigger_id` the Management API
// assigns (post-login, pre-user-registration, ...). `bindings` is exactly what
// `api.triggers.listBindings()` already returns, unreshaped - array order is the trigger's live
// execution order.
async function fetchTriggerRecord(
  api: Auth0ManagementApiClient,
  triggerId: string
): Promise<Record<string, unknown>> {
  return { trigger_id: triggerId, bindings: await api.triggers.listBindings(triggerId) };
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
// pull does, so the file written afterward reflects exactly what's now live (fresh binding ids,
// etc.) - same "fetch the real result back" pattern pushEntity.ts relies on for every other entity.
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

  return {
    trigger_id: triggerId,
    bindings: await api.triggers.updateBindings(triggerId, refs),
  };
}
