import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListRolesParams = Management.ListRolesRequestParameters;
export type Role = Management.Role;

// https://auth0.com/docs/api/management/v2/roles/get-roles
export function buildListRolesRequest(
  params?: ListRolesParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:roles"], scopes);
  return {
    method: "GET",
    path: "/roles",
    query: params,
  };
}
