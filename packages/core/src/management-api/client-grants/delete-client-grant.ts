import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/client-grants/delete-client-grants-by-id
export function buildDeleteClientGrantRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:client_grants"], scopes);
  return {
    method: "DELETE",
    path: `/client-grants/${encodeURIComponent(id)}`,
  };
}
