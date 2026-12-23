import { strict as assert } from "node:assert";
import { formatStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { findEntityDefinition } from "./entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "./localEntityFiles.js";
import { trimBinding } from "./triggersEntity.js";

// Trigger types managed through a different resource entirely, not the generic add/remove
// reconciliation this file otherwise does - custom-token-exchange actions are wired via Token
// Exchange Profiles (generate/entity-handlers/tokenExchangeProfiles.ts); event-stream actions via
// the separate event-streams entity (validate/utils/definitions.ts), which is also what actually
// creates the binding this project never has to (an event stream's own `action` destination
// auto-binds its action to the "event-stream" trigger as a side effect, confirmed 2026-12-23 after
// a real tenant refused to delete one of these with a 409 "bound to a trigger" - so the generic
// bindings endpoint *does* still apply here, this project just never needs to call it to bind one;
// EXCLUDED_TRIGGER_IDS only means "this project's own reconciliation doesn't manage this trigger",
// not "no real binding exists"). deleteEntity.ts's deleteEventStreamDestinationAction unbinds the
// "event-stream" case directly, via unbindActionFromTrigger, specifically because
// unbindActionFromTriggers' own generic per-action scan (below) skips it for this same reason.
// Ported from the legacy src/deploy/buildTriggers.ts's own EXCLUDED_TRIGGER_IDS. Exported for
// triggersEntity.ts, which excludes the same two trigger ids from the "triggers" entity itself.
export const EXCLUDED_TRIGGER_IDS = ["event-stream", "custom-token-exchange"];

// Before a brand-new "actions" file is imported, asks whether to deploy it immediately. Superseded
// 2026-12-2X: a brand-new Action used to always deploy on its first import regardless of
// `all_changes_deployed` (confirmed with the user 2026-12-23 at the time), but that left no way to
// import one as an undeployed draft - e.g. a migrated action with real external side effects (a
// third-party analytics call, say) that shouldn't go live sight-unseen the moment it's created.
// Mutates the local metadata.json's own `all_changes_deployed` field to match the answer -
// entityRegistry.ts's own "actions" entry now keys its deploy decision purely off that field, for
// push and import alike (see that entity's own publishAfterWrite comment), so setting it here,
// before import ever calls create(), is what actually drives whether this particular import
// deploys. A "yes" also leaves the action eligible for reconcileActionTriggerBindings' own
// per-trigger bind prompt right after (below) - that function already no-ops when
// all_changes_deployed isn't true, so no change was needed there. Skipped under --yes, same
// reasoning as the secret-scaffold prompt declining rather than guessing under that flag: there's
// no safe non-interactive default for "should this go live", so whatever the file's own
// all_changes_deployed already says (e.g. carried over from wherever it was migrated from) is left
// alone instead of being overridden either way. Called once per new "actions" file about to be
// imported - see push.ts's importAllForEntityAndReport/importFileAndReport for the two call sites.
export async function confirmActionDeployment(
  tenantDir: string,
  prompts: PromptSession,
  baseFileName: string,
  skipConfirm: boolean
): Promise<void> {
  if (skipConfirm) return;

  const actionsEntity = findEntityDefinition("actions");
  assert(actionsEntity, 'No "actions" entity registered.');

  const record = await readEntityRecord(tenantDir, actionsEntity, baseFileName);
  const displayName = typeof record.name === "string" ? record.name : baseFileName;

  const deploy = await prompts.confirm(
    `Deploy "${displayName}" and bind it to its trigger(s) now? ` +
      `(No imports it as an undeployed draft instead.)`
  );

  await writeEntityRecord(
    tenantDir,
    actionsEntity,
    { ...record, all_changes_deployed: deploy },
    baseFileName
  );
}

// After a push/import leaves a local action deployed (`all_changes_deployed: true`), offers to
// bind it to each of its `supported_triggers` it isn't already bound to - additive only, by design
// (confirmed with the user 2026-12-08): an action's `all_changes_deployed` only describes whether
// its code is built and deployed, not whether it should be live in a flow (the Management API's
// own `Action` type has no "is this bound" field at all - a trigger's own binding list is the only
// ground truth), so this never removes a binding on its own. Asks once per not-yet-bound trigger
// (skippable via `options.skipConfirm`, same convention as reconcileModuleVersion.ts's own
// skipConfirm) rather than binding silently - confirmed with the user 2026-12-23 that generating,
// importing, and binding a brand-new Action should be able to happen in one go, which needs this to
// actually ask instead of leaving a freshly-deployed Action unbound until someone remembers to wire
// it up by hand. A "yes" also writes the refreshed bindings straight back to
// tenants/<tenant>/triggers/<id>.json (same trimmed shape a `push`/`pull` of the "triggers" entity
// itself would write - see triggersEntity.ts's trimBinding) - otherwise that file would silently go
// stale the moment this binds something outside of an explicit push/pull of "triggers". Called once
// per pushed/imported baseFileName from push.ts/watch.ts/generate's offerToImportCreated.ts,
// mirroring reconcileModuleVersion.ts's reconcileAfterModulePublish call sites.
export async function reconcileActionTriggerBindings(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  baseFileName: string,
  options: { skipConfirm: boolean }
): Promise<void> {
  const actionsEntity = findEntityDefinition("actions");
  assert(actionsEntity, 'No "actions" entity registered.');
  const triggersEntity = findEntityDefinition("triggers");
  assert(triggersEntity, 'No "triggers" entity registered.');

  const record = await readEntityRecord(tenantDir, actionsEntity, baseFileName);
  if (record.all_changes_deployed !== true) return;

  const id = record[actionsEntity.identifierField as string];
  assert(
    typeof id === "string",
    `"actions/${baseFileName}.json" is missing "${actionsEntity.identifierField}".`
  );

  const supportedTriggers = Array.isArray(record.supported_triggers)
    ? (record.supported_triggers as Array<{ id?: unknown }>)
    : [];
  const displayName = typeof record.name === "string" ? record.name : id;

  for (const trigger of supportedTriggers) {
    const triggerId = trigger.id;
    if (typeof triggerId !== "string" || EXCLUDED_TRIGGER_IDS.includes(triggerId))
      continue;

    const bindings = await api.triggers.listBindings(triggerId);
    if (bindings.some((binding) => binding.action?.id === id)) continue; // already bound

    if (!options.skipConfirm) {
      const proceed = await prompts.confirm(
        `Bind "${displayName}" to trigger "${triggerId}" now that it's deployed?`
      );
      if (!proceed) continue;
    }

    // The update call replaces the *entire* bindings list in one shot, so every existing binding
    // - including one for an action this tool doesn't track at all (bound from the dashboard, an
    // installed integration, etc.) - has to be echoed back exactly as read, not just the one
    // being added. Re-specifying by the binding's own `binding_id` (rather than re-deriving an
    // `action_id`/`action_name` ref) is what makes that safe regardless of what the binding
    // actually points at. display_name is carried forward too, defensively - not confirmed
    // against a live tenant whether omitting it would reset it, so it's passed through rather
    // than assumed harmless to drop.
    const existingRefs = bindings.map((binding) => ({
      ref: { type: "binding_id" as const, value: binding.id as string },
      display_name: binding.display_name,
    }));
    const newRef = {
      ref: { type: "action_id" as const, value: id },
      display_name: displayName,
    };

    const updated = await api.triggers.updateBindings(triggerId, [
      ...existingRefs,
      newRef,
    ]);
    await writeEntityRecord(tenantDir, triggersEntity, {
      trigger_id: triggerId,
      bindings: updated.map(trimBinding),
    });
    prompts.print(formatStepDone(`Bound "${displayName}" to trigger "${triggerId}".`));
  }
}

// Unbinds one action from one specific trigger id, live, and refreshes that trigger's own local
// tenants/<tenant>/triggers/<id>.json file to match (same trimmed shape a real pull/push of
// "triggers" would write - see triggersEntity.ts's trimBinding) - rather than leaving that file
// claiming a binding that no longer exists, or even still pointing at an action that's about to be
// deleted entirely. A no-op (returns false) when the action wasn't actually bound to this trigger.
// Factored out of unbindActionFromTriggers' own loop body so deleteEntity.ts's own
// deleteEventStreamDestinationAction can target just the one trigger id it needs ("event-stream") -
// EXCLUDED_TRIGGER_IDS deliberately keeps that one out of unbindActionFromTriggers' own generic
// per-action scan (see that const's own comment), so this is the only way to unbind it.
export async function unbindActionFromTrigger(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  triggerId: string,
  actionId: string
): Promise<boolean> {
  const triggersEntity = findEntityDefinition("triggers");
  assert(triggersEntity, 'No "triggers" entity registered.');

  const bindings = await api.triggers.listBindings(triggerId);
  if (!bindings.some((binding) => binding.action?.id === actionId)) return false;

  // Echoes back every other binding unchanged, by its own binding_id - same approach
  // reconcileActionTriggerBindings uses to add one, just filtering one out here instead.
  const remainingRefs = bindings
    .filter((binding) => binding.action?.id !== actionId)
    .map((binding) => ({
      ref: { type: "binding_id" as const, value: binding.id as string },
      display_name: binding.display_name,
    }));

  const updated = await api.triggers.updateBindings(triggerId, remainingRefs);
  await writeEntityRecord(tenantDir, triggersEntity, {
    trigger_id: triggerId,
    bindings: updated.map(trimBinding),
  });
  return true;
}

// Removes an action from every trigger it's currently bound to - the Management API refuses to
// hard-delete an action while it's still bound, so deleteEntity.ts calls this first, both for a
// single-file delete and an orphan sweep, before the action itself is actually deleted. Scans every
// trigger id rather than relying on a local "actions" record's own `supported_triggers` (that list
// only says what a trigger *could* bind to, not where it's actually bound - and an orphaned remote
// record has no local file at all to read one from). EXCLUDED_TRIGGER_IDS is skipped for the same
// reason triggersEntity.ts's own records exclude them - those triggers bind through a different
// resource entirely, never the generic bindings endpoint this touches (`event-stream` turned out to
// be an exception to that, in practice - see deleteEventStreamDestinationAction's own comment on
// why it still needs unbindActionFromTrigger directly for that one). Returns the trigger ids the
// action was actually unbound from, for the caller to report.
export async function unbindActionFromTriggers(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  actionId: string
): Promise<string[]> {
  const triggers = await api.triggers.listTriggers();
  const unboundFrom: string[] = [];

  for (const trigger of triggers) {
    const triggerId = trigger.id;
    if (EXCLUDED_TRIGGER_IDS.includes(triggerId)) continue;
    if (await unbindActionFromTrigger(api, tenantDir, triggerId, actionId)) {
      unboundFrom.push(triggerId);
    }
  }

  return unboundFrom;
}
