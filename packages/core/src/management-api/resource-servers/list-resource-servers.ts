import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListResourceServersParams = Management.ListResourceServerRequestParameters;
export type ResourceServer = Management.ResourceServer;

// https://auth0.com/docs/api/management/v2/resource-servers/get-resource-servers
export function buildListResourceServersRequest(
  params?: ListResourceServersParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:resource_servers"], scopes);
  return {
    method: "GET",
    path: "/resource-servers",
    query: params,
  };
}
