import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListConnectionsParams = Management.ListConnectionsQueryParameters;
export type ConnectionForList = Management.ConnectionForList;

// https://auth0.com/docs/api/management/v2/connections/get-connections
//
// Paginates by checkpoint (from/take), not offset (page/per_page) - confirmed directly against
// the SDK's own ListConnectionsQueryParameters, which has no page/per_page at all. See index.ts's
// own list(), which walks every page via paginateAllCheckpoint, same as client-grants.
//
// `strategy` filters server-side to just the given strategies (e.g. ["auth0"] for database
// connections) - entityRegistry.ts's own "connections"/"database-connections" entries use this to
// split the one underlying resource into two local entity types without each needing its own API
// module.
export function buildListConnectionsRequest(
  params?: ListConnectionsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:connections"], scopes);
  return {
    method: "GET",
    path: "/connections",
    query: params,
  };
}
