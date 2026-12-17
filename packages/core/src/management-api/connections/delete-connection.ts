import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/connections/delete-connections-by-id
export function buildDeleteConnectionRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:connections"], scopes);
  return {
    method: "DELETE",
    path: `/connections/${encodeURIComponent(id)}`,
  };
}
