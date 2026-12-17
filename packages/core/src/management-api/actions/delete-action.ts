import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type DeleteActionParams = Management.DeleteActionRequestParameters;

// https://auth0.com/docs/api/management/v2/actions/delete-action
//
// The API itself refuses this if the action is still bound to a trigger, unless `force: true` -
// no client-side guard needed here, same reasoning as delete-client.ts: the broader
// AUTH0_ALLOW_DELETE-style decision belongs one layer up, in whatever code decides what to delete.
export function buildDeleteActionRequest(
  id: string,
  params?: DeleteActionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:actions"], scopes);
  return {
    method: "DELETE",
    path: `/actions/actions/${encodeURIComponent(id)}`,
    query: params,
  };
}
