import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/actions/delete-action-module
//
// The API itself refuses this if the module is still referenced by any action (PreconditionFailed)
// - no client-side guard needed here, same reasoning as delete-client.ts: the broader
// AUTH0_ALLOW_DELETE-style decision belongs one layer up, in whatever code decides what to delete.
export function buildDeleteActionModuleRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:actions"], scopes);
  return {
    method: "DELETE",
    path: `/actions/modules/${encodeURIComponent(id)}`,
  };
}
