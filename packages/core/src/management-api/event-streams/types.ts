import type { Management } from "auth0";

// The installed SDK's own `EventStreamWebhookBasicAuth`/`BearerAuth`/`CustomHeaderAuth` types are
// used for BOTH the create/update request body and the get/list response (one shared type, not a
// request/response pair) - so none of them carry the real write-only secret field
// (`password`/`token`/`header_value`), only the parts a response actually echoes back
// (`username`/`header_key`). Confirmed against `auth0-deploy-cli`'s own
// `eventStreamDefaults` (`src/context/defaults.ts`), which masks exactly these three field names
// on export - the real API plainly accepts them on write, the SDK's generated types just don't
// model it. These three replace the SDK's versions for every write path (create/update) in this
// entity; the SDK's own types are still used as-is for the read side (get/list), where the gap
// doesn't matter - there's genuinely nothing to send there.
export interface EventStreamWebhookBasicAuthWrite {
  method: "basic";
  username: string;
  password: string;
}
export interface EventStreamWebhookBearerAuthWrite {
  method: "bearer";
  token: string;
}
export interface EventStreamWebhookCustomHeaderAuthWrite {
  method: "custom_header";
  header_key: string;
  header_value: string;
}
export type EventStreamWebhookAuthorizationWrite =
  | EventStreamWebhookBasicAuthWrite
  | EventStreamWebhookBearerAuthWrite
  | EventStreamWebhookCustomHeaderAuthWrite;

export interface EventStreamWebhookDestinationWrite {
  type: "webhook";
  configuration: {
    webhook_endpoint: string;
    webhook_authorization: EventStreamWebhookAuthorizationWrite;
  };
}

// Also hand-authored, not reused from the SDK - the installed SDK (confirmed by grepping its own
// generated types.d.ts) doesn't export an `UpdateEventStreamRequestContent` type at all, despite
// `EventStreamsClient.update()`'s own signature referencing `Management.UpdateEventStreamRequestContent`
// by name. Rather than reference a type that doesn't exist, every write-path type for this entity
// is hand-authored here, directly against the live OpenAPI reference
// (`tools/openapi/reference/eventStreams.md`) instead of the SDK's own (demonstrably incomplete)
// generated types - see `management-api/AGENTS.md`'s "unless the SDK's generated type is
// demonstrably wrong" carve-out.
export type CreateEventStreamDestination =
  | EventStreamWebhookDestinationWrite
  | Management.EventStreamEventBridgeDestination
  | Management.EventStreamActionDestination;

export interface CreateEventStreamParams {
  name?: string;
  subscriptions?: Management.EventStreamSubscription[];
  destination: CreateEventStreamDestination;
  status?: Management.EventStreamStatusEnum;
}

// webhook-only - not a `oneOf` with `eventbridge`/`action` the way create's own destination is.
// The live OpenAPI reference's own `UpdateEventStreamRequestContent.destination` claims
// `webhook`/`action` (no `eventbridge`), but a real push against a real tenant (2026-12-18) showed
// the live API rejects resending an unchanged `action` destination too - see
// update-event-stream.ts's own handling of this (and its longer comment) for why this type now
// matches the real, confirmed-by-trial behavior rather than the published schema. Neither an
// EventBridge destination's AWS account/region nor an action's own `action_id` has anything this
// endpoint can actually change - both are set-once bindings.
export type UpdateEventStreamDestination = EventStreamWebhookDestinationWrite;

export interface UpdateEventStreamParams {
  name?: string;
  subscriptions?: Management.EventStreamSubscription[];
  destination?: UpdateEventStreamDestination;
  status?: Management.EventStreamStatusEnum;
}

export type EventStream = Management.EventStreamResponseContent;
