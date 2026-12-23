import { strict as assert } from "node:assert";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../../bootstrapTenant.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import {
  metadataFilePath,
  readEntityRecord,
  writeEntityRecord,
} from "../../localEntityFiles.js";
import { importSingleFile } from "../../pushEntity.js";
import { selectMultiple } from "../../selectMultiple.js";
import type { CreatedRecord } from "../offerToImportCreated.js";
import { writeAction } from "./actions.js";

// Mirrors the live OpenAPI reference's own `EventStreamSubscribeEventsEventTypeEnum` (confirmed
// 2026-12-18 via `tools/openapi/.cache/management-api-oas.json` after `npm run openapi:update`).
// Unlike most hardcoded enum lists in this project, there's no committed
// `tools/openapi/reference/eventStreams.md` "Enums" section to test this against -
// `tools/openapi/update-schema.ts` only extracts enums from operation *parameters*, and this one
// lives on a request/response body field instead, for every operation this project wraps. Re-check
// this list by hand against that same cached schema's `EventStreamSubscribeEventsEventTypeEnum` if
// it's ever touched again.
const EVENT_TYPES = [
  "connection.created",
  "connection.deleted",
  "connection.updated",
  "group.created",
  "group.deleted",
  "group.member.added",
  "group.member.deleted",
  "group.role.assigned",
  "group.role.deleted",
  "group.updated",
  "organization.client.added",
  "organization.client.removed",
  "organization.client.updated",
  "organization.connection.added",
  "organization.connection.removed",
  "organization.connection.updated",
  "organization.created",
  "organization.deleted",
  "organization.group.role.assigned",
  "organization.group.role.deleted",
  "organization.member.added",
  "organization.member.deleted",
  "organization.member.role.assigned",
  "organization.member.role.deleted",
  "organization.updated",
  // Not supported
  // "role.created",
  // "role.deleted",
  // "role.updated",
  // "user.role.assigned",
  // "user.role.deleted",
  "user.created",
  "user.deleted",
  "user.updated",
] as const;

// Matches `actions.ts`'s own `BLANK_ACTION_TRIGGERS` entry for this trigger exactly - not
// imported from there since that list isn't exported (only `writeAction` is).
const EVENT_STREAM_TRIGGER = { id: "event-stream", version: "v1" } as const;

// Matches flows.ts's/forms.ts's own deriveFlowName/deriveFormName - the part of a template
// directory's own "Event Stream > <name>" name after the type prefix.
export function deriveEventStreamName(templateDir: string): string {
  const parts = basename(templateDir).split(" > ");
  return parts.slice(1).join(" > ");
}

interface ImportedAction {
  name: string;
  id: string;
}

// Only an Action that's already been imported/pushed (has a real `id` locally) - an event
// stream's `action` destination references a live `action_id` directly, not a name resolved at
// push time (confirmed with the user 2026-12-18 - see entityRegistry.ts's own "event-streams"
// entry and event-streams/README.md's "Actions tie-in" section for why), so a not-yet-imported
// Action simply can't be referenced yet - see createAndImportDestinationAction below for the
// alternative when there's no suitable one yet.
function readImportedActions(actionsDir: string): ImportedAction[] {
  if (!existsSync(actionsDir)) return [];
  return readdirSync(actionsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const metadataPath = join(actionsDir, entry.name, "metadata.json");
      if (!existsSync(metadataPath)) return [];
      const metadata = JSON.parse(readFileSync(metadataPath, "utf-8")) as Record<
        string,
        unknown
      >;
      if (typeof metadata.id !== "string" || typeof metadata.name !== "string") return [];
      return [{ name: metadata.name, id: metadata.id }];
    });
}

// Scaffolds a brand-new blank Action on the "event-stream" trigger (same trigger/version
// `generate`'s own standalone "Actions" type already offers - see actions.ts's own
// `BLANK_ACTION_TRIGGERS`), then imports (and deploys) it immediately rather than leaving it as a
// local-only draft the way a standalone blank Action normally is left for the user to import
// later: this action needs a real, live `action_id` right now, to put directly into the event
// stream record this same generate run is about to write - there's no local-only placeholder for
// an `action` destination to fall back on (unlike every other generate handler, which stays
// entirely file-only until `offerToImportCreated` runs at the very end - see that module's own
// comment on why). `all_changes_deployed: true` is what makes importSingleFile also deploy it
// (entityRegistry.ts's own "actions" entry) - without that, the action would exist but never
// execute. No trigger-binding reconciliation needed afterward (reconcileActionTriggerBindings,
// used by watch.ts/push for every other trigger) - "event-stream" is one of
// reconcileTriggerBindings.ts's own EXCLUDED_TRIGGER_IDS, since this destination id *is* the whole
// binding; the generic bindings endpoint never comes into it. `defaultName` is the caller's own
// choice - selectDestinationAction below picks between the generic `[Event Stream] <name>` shape
// (blank path) and a template's own suggested action name, when it has one.
async function createAndImportDestinationAction(
  tenantsRoot: string,
  tenantName: string,
  tenantDir: string,
  defaultName: string,
  prompts: PromptSession
): Promise<ImportedAction> {
  const nameInput = await prompts.text(`Action name (default: ${defaultName})`);
  const actionName = nameInput || defaultName;
  assert(actionName, "An action name is required.");

  writeAction(undefined, tenantDir, actionName, [], EVENT_STREAM_TRIGGER, true);

  const actionsEntity = findEntityDefinition("actions");
  if (!actionsEntity) throw new Error('"actions" isn\'t registered in entityRegistry.ts');

  const { api } = await bootstrapTenant(tenantsRoot, prompts, tenantName, {
    requireWriteAccess: true,
  });
  const { filePath } = await importSingleFile(api, tenantDir, actionsEntity, actionName);
  printStepDone(`Imported ${filePath}`);

  const imported = await readEntityRecord(tenantDir, actionsEntity, actionName);
  const id = imported.id;
  assert(
    typeof id === "string",
    `Importing "${actionName}" didn't return a real action id.`
  );
  return { name: actionName, id };
}

// Offers every already-imported local Action, plus the option to scaffold (and immediately
// import/deploy) a brand-new one on the spot - skips straight to the latter when there isn't one
// to choose from yet, rather than asking a question with only one real answer.
// `suggestedActionName` comes from a template's own `destination.configuration.action_id` (a
// friendly name, never a real id - see handleEventStream's own template branch below); a local
// Action already imported under that exact name is used with no prompt at all (same "a same-named
// entry overrides" precedent universalLoginTemplate.ts's own built-in/external merge already set),
// and it's what a freshly scaffolded blank Action defaults its own name to instead of the generic
// `[Event Stream] <name>` shape, when nothing already matches.
async function selectDestinationAction(
  tenantsRoot: string,
  tenantName: string,
  tenantDir: string,
  eventStreamName: string,
  prompts: PromptSession,
  suggestedActionName?: string
): Promise<ImportedAction> {
  const actions = readImportedActions(join(tenantDir, "actions"));

  const suggestedMatch = suggestedActionName
    ? actions.find((action) => action.name === suggestedActionName)
    : undefined;
  if (suggestedMatch) return suggestedMatch;

  const defaultNewActionName = suggestedActionName ?? `[Event Stream] ${eventStreamName}`;

  if (actions.length === 0) {
    return createAndImportDestinationAction(
      tenantsRoot,
      tenantName,
      tenantDir,
      defaultNewActionName,
      prompts
    );
  }

  const choice = await prompts.select<ImportedAction | "__new__">(
    "Which Action should this event stream send events to?",
    [
      ...actions.map((action) => ({
        label: `${action.name} (${action.id})`,
        value: action as ImportedAction | "__new__",
      })),
      { label: "Generate a new blank Action", value: "__new__" as const },
    ]
  );
  if (choice !== "__new__") return choice;

  return createAndImportDestinationAction(
    tenantsRoot,
    tenantName,
    tenantDir,
    defaultNewActionName,
    prompts
  );
}

// Blank path (no templateDir) builds the record from these prompts directly. A real external
// `Event Stream > <name>` template (its own `event.json`, matching flow.json's/form.json's own
// one-file-per-template convention) is instead taken close to verbatim - subscriptions and status
// as-is, only `destination.configuration.action_id` ever gets substituted: an event stream's
// `action` destination always needs a real, live `action_id` (confirmed with the user 2026-12-18 -
// see entityRegistry.ts's own "event-streams" entry and event-streams/README.md's "Actions tie-in"
// section), never a name resolved later at push time the way flows.ts's/forms.ts's own
// connection_id/flow_id placeholders are - so a template's own action_id is only ever a friendly
// suggested name (e.g. "User Created Event Stream Action"), passed through to
// selectDestinationAction's own suggestedActionName. Either path is still only ever an `action`
// destination - a template with any other destination type fails clearly instead of silently
// dropping it (both `webhook`/`eventbridge` are still fully pullable/pushable, just not something
// this flow builds interactively).
export async function handleEventStream({
  tenantsRoot,
  tenantName,
  tenantDir,
  templateDir,
  prompts,
}: {
  tenantsRoot: string;
  tenantName: string;
  tenantDir: string;
  templateDir: string | undefined;
  prompts: PromptSession;
}): Promise<CreatedRecord[]> {
  const entity = findEntityDefinition("event-streams");
  if (!entity) throw new Error('"event-streams" isn\'t registered in entityRegistry.ts');

  const defaultName = templateDir ? deriveEventStreamName(templateDir) : undefined;
  const nameInput = await prompts.text(
    defaultName ? `Event stream name (default: ${defaultName})` : "Event stream name"
  );
  const name = nameInput || defaultName;
  assert(name, "A name is required.");
  assert(
    !existsSync(metadataFilePath(tenantDir, entity, name)),
    `File already exists: ${metadataFilePath(tenantDir, entity, name)}`
  );

  let subscriptions: { event_type: string }[];
  let status: string;
  let suggestedActionName: string | undefined;

  if (templateDir) {
    const templatePath = join(templateDir, "event.json");
    assert(existsSync(templatePath), `No event.json found in template: ${templateDir}`);
    const template = JSON.parse(readFileSync(templatePath, "utf-8")) as Record<
      string,
      unknown
    >;

    const destination = template.destination as
      { type?: string; configuration?: { action_id?: string } } | undefined;
    assert(
      destination?.type === "action",
      `"${basename(templateDir)}" has a "${String(destination?.type)}" destination - generate ` +
        'only supports an "action" destination template.'
    );

    subscriptions = template.subscriptions as { event_type: string }[];
    status = typeof template.status === "string" ? template.status : "enabled";
    suggestedActionName = destination.configuration?.action_id;
  } else {
    const eventTypes = await selectMultiple(
      prompts,
      "Which event type(s) should this stream subscribe to?",
      EVENT_TYPES.map((eventType) => ({ label: eventType, value: eventType })),
      "Done choosing event types"
    );
    assert(eventTypes.length > 0, "At least one event type is required.");
    subscriptions = eventTypes.map((event_type) => ({ event_type }));

    const enabled = await prompts.confirm("Enable this event stream immediately?");
    status = enabled ? "enabled" : "disabled";
  }

  const selectedAction = await selectDestinationAction(
    tenantsRoot,
    tenantName,
    tenantDir,
    name,
    prompts,
    suggestedActionName
  );

  const record = {
    name,
    subscriptions,
    // Always an `action` destination - see this function's own doc comment above.
    destination: {
      type: "action",
      configuration: { action_id: selectedAction.id },
    },
    status,
  };

  const filePath = await writeEntityRecord(tenantDir, entity, record, name);
  printStepDone(`Created ${filePath}`);

  return [{ entity, baseFileName: name }];
}
