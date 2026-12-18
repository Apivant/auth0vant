import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";
import type { CreateEventStreamParams } from "./types.js";

export type { CreateEventStreamParams } from "./types.js";

// Fields a pulled/copied event stream record has (EventStreamResponseContent's own shape) that
// create doesn't accept - all three are server-assigned.
const STRIPPED_CREATE_FIELDS = ["id", "created_at", "updated_at"] as const;

// https://auth0.com/docs/api/management/v2/event-streams/post-event-streams
export function buildCreateEventStreamRequest(
  params: CreateEventStreamParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:event_streams"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-event-stream"
  );

  return {
    method: "POST",
    path: "/event-streams",
    body,
  };
}
