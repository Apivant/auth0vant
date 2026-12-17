import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListClientGrantsParams = Management.ListClientGrantsRequestParameters;
export type ClientGrant = Management.ClientGrantResponseContent;

// https://auth0.com/docs/api/management/v2/client-grants/get-client-grants
//
// Paginates by checkpoint (from/take), not offset (page/per_page) - confirmed directly against
// the SDK's own ListClientGrantsRequestParameters, which has no page/per_page at all. See
// index.ts's own list(), which walks every page via paginateAllCheckpoint.
//
// The response shape itself depends on whether `take`/`from` are present at all - confirmed
// against a real tenant: a bare `GET /client-grants` (no params) returns a plain array, but
// adding `take` (which index.ts's list() always does, to drive pagination) switches it to
// `{ next?: string, client_grants?: ClientGrant[] }` - an opaque `next` cursor, not the last
// item's own id. This builder doesn't care either way (it just forwards whatever params it's
// given), but a caller building a request by hand should expect the envelope the moment it sets
// `take` or `from`.
export function buildListClientGrantsRequest(
  params?: ListClientGrantsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:client_grants"], scopes);
  return {
    method: "GET",
    path: "/client-grants",
    query: params,
  };
}
