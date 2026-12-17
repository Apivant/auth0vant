import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type GetResourceServerParams = Management.GetResourceServerRequestParameters;
export type ResourceServer = Management.ResourceServer;

// https://auth0.com/docs/api/management/v2/resource-servers/get-resource-servers-by-id
export function buildGetResourceServerRequest(
  id: string,
  params?: GetResourceServerParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:resource_servers"], scopes);
  return {
    method: "GET",
    path: `/resource-servers/${encodeURIComponent(id)}`,
    query: params,
  };
}
