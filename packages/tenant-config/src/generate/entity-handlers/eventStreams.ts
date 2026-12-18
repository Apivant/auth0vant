import { strict as assert } from "node:assert";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { metadataFilePath, writeEntityRecord } from "../../localEntityFiles.js";
import { selectMultiple } from "../../selectMultiple.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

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
  "role.created",
  "role.deleted",
  "role.updated",
  "user.created",
  "user.deleted",
  "user.role.assigned",
  "user.role.deleted",
  "user.updated",
] as const;

interface ImportedAction {
  name: string;
  id: string;
}

// Only an Action that's already been imported/pushed (has a real `id` locally) - an event
// stream's `action` destination references a live `action_id` directly, not a name resolved at
// push time (confirmed with the user 2026-12-18 - see entityRegistry.ts's own "event-streams"
// entry and event-streams/README.md's "Actions tie-in" section for why), so a not-yet-imported
// Action simply can't be referenced yet.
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

// No template concept for this entity (unlike Grant/API/Action/Action Module, which still prefer
// a real external template when one's available) - an event stream is always built from these
// prompts directly, and only ever as an `action` destination (confirmed with the user 2026-12-18 -
// webhook/eventbridge destinations are still fully pullable/pushable, just not something this
// blank scaffold builds interactively).
export async function handleEventStream(
  tenantDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const entity = findEntityDefinition("event-streams");
  if (!entity) throw new Error('"event-streams" isn\'t registered in entityRegistry.ts');

  const actions = readImportedActions(join(tenantDir, "actions"));
  assert(
    actions.length > 0,
    "No imported local Actions found - an event stream's action destination references an " +
      "already-imported Action by id. Generate (or pull) and import one first - the " +
      '"event-stream" trigger (this project\'s own blank Action flow) is meant for exactly this.'
  );

  const name = await prompts.text("Event stream name");
  assert(name, "A name is required.");
  assert(
    !existsSync(metadataFilePath(tenantDir, entity, name)),
    `File already exists: ${metadataFilePath(tenantDir, entity, name)}`
  );

  const eventTypes = await selectMultiple(
    prompts,
    "Which event type(s) should this stream subscribe to?",
    EVENT_TYPES.map((eventType) => ({ label: eventType, value: eventType })),
    "Done choosing event types"
  );
  assert(eventTypes.length > 0, "At least one event type is required.");

  const selectedAction = await prompts.select(
    "Which Action should this event stream send events to?",
    actions.map((action) => ({ label: `${action.name} (${action.id})`, value: action }))
  );

  const enabled = await prompts.confirm("Enable this event stream immediately?");

  const record = {
    name,
    subscriptions: eventTypes.map((event_type) => ({ event_type })),
    destination: {
      type: "action",
      configuration: { action_id: selectedAction.id },
    },
    status: enabled ? "enabled" : "disabled",
  };

  const filePath = await writeEntityRecord(tenantDir, entity, record, name);
  console.log(`Created: ${filePath}`);

  return [{ entity, baseFileName: name }];
}
