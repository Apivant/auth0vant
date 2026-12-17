import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/resource-servers/delete-resource-servers-by-id
//
// No is_system guard here - that needs the record's own current state (is_system isn't knowable
// from just an id), so it lives one level up in index.ts's own delete(), which fetches first. See
// that file's comment.
export function buildDeleteResourceServerRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:resource_servers"], scopes);
  return {
    method: "DELETE",
    path: `/resource-servers/${encodeURIComponent(id)}`,
  };
}
