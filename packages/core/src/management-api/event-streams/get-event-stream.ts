import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/event-streams/get-event-streams-by-id
export function buildGetEventStreamRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:event_streams"], scopes);
  return {
    method: "GET",
    path: `/event-streams/${encodeURIComponent(id)}`,
  };
}
