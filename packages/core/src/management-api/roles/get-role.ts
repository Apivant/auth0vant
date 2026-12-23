import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type Role = Management.Role;

// https://auth0.com/docs/api/management/v2/roles/get-roles-by-id
//
// No query parameters - the SDK's own request types have none for this one endpoint.
export function buildGetRoleRequest(id: string, scopes?: string[]): RequestDescriptor {
  requireScopes(["read:roles"], scopes);
  return {
    method: "GET",
    path: `/roles/${encodeURIComponent(id)}`,
  };
}
