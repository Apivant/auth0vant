import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";
import type { UpdateEventStreamParams } from "./types.js";

export type { UpdateEventStreamParams } from "./types.js";

// Fields a pulled/copied event stream record has that update doesn't accept at all - all three
// are server-assigned, same as create's own strip.
const STRIPPED_UPDATE_FIELDS = ["id", "created_at", "updated_at"] as const;

// https://auth0.com/docs/api/management/v2/event-streams/patch-event-streams-by-id
//
// An `eventbridge` or `action` destination's own `destination` is dropped from the body entirely,
// not just passed through - only a `webhook` destination's `destination` is ever actually sent.
// The live OpenAPI reference's own `UpdateEventStreamRequestContent.destination` claims a `oneOf`
// of `webhook`/`action` (no `eventbridge`), but a real push against a real tenant (2026-12-18)
// showed the live API rejects resending an unchanged `action` destination too - "The stream
// details provided in the request are not valid." - the same shape of gap already found twice over
// for this entity (see event-streams/README.md's own "Hand-authored write types" section): the
// published schema doesn't match the real server's behavior here, so this treats destination
// updates as webhook-only, confirmed-by-trial rather than by the docs. Resending `destination`
// unconditionally would otherwise fail every single push of an eventbridge/action stream with a
// 400 - not a one-off invalid shape a user would have to go out of their way to create (unlike
// client-grants' own "no client-side shape validation" precedent), but the ordinary, unavoidable
// shape of this entity's own local records. Neither an EventBridge destination's AWS account/region
// nor an action's own `action_id` has anything this endpoint could legitimately change anyway -
// both are set-once bindings, same as `webhook_endpoint`/`webhook_authorization` are the one
// destination shape actually meant to be edited after creation (rotating a secret, changing the
// target URL).
export function buildUpdateEventStreamRequest(
  id: string,
  params: UpdateEventStreamParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:event_streams"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-event-stream"
  );

  if (
    body.destination &&
    typeof body.destination === "object" &&
    (body.destination as Record<string, unknown>).type !== "webhook"
  ) {
    delete body.destination;
  }

  return {
    method: "PATCH",
    path: `/event-streams/${encodeURIComponent(id)}`,
    body,
  };
}
