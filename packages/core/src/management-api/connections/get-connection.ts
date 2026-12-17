import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type GetConnectionParams = Management.GetConnectionRequestParameters;
export type Connection = Management.GetConnectionResponseContent;

// https://auth0.com/docs/api/management/v2/connections/get-connections-by-id
export function buildGetConnectionRequest(
  id: string,
  params?: GetConnectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:connections"], scopes);
  return {
    method: "GET",
    path: `/connections/${encodeURIComponent(id)}`,
    query: params,
  };
}
