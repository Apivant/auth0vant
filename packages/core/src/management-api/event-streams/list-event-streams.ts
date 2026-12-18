import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export interface ListEventStreamsParams {
  from?: string;
  take?: number;
}

// https://auth0.com/docs/api/management/v2/event-streams/get-event-streams
//
// Paginates by checkpoint (from/take), not offset (page/per_page) - same shape as client-grants
// (see client-grants/README.md's own "Checkpoint pagination" section). `take` always switches the
// response from a bare array to an envelope (confirmed against the live OpenAPI reference's own
// `ListEventStreamsResponseContent`: `{ eventStreams?: EventStream[], next?: string }`) - this
// builder doesn't care either way, it just forwards whatever params it's given; see index.ts's own
// list(), which walks every page via paginateAllCheckpoint and always sets `take`.
export function buildListEventStreamsRequest(
  params?: ListEventStreamsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:event_streams"], scopes);
  return {
    method: "GET",
    path: "/event-streams",
    query: params,
  };
}
