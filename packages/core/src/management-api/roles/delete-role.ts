import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/roles/delete-roles-by-id
export function buildDeleteRoleRequest(id: string, scopes?: string[]): RequestDescriptor {
  requireScopes(["delete:roles"], scopes);
  return {
    method: "DELETE",
    path: `/roles/${encodeURIComponent(id)}`,
  };
}
