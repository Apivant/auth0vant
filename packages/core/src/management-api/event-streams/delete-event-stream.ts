import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/event-streams/delete-event-streams-by-id
export function buildDeleteEventStreamRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:event_streams"], scopes);
  return {
    method: "DELETE",
    path: `/event-streams/${encodeURIComponent(id)}`,
  };
}
