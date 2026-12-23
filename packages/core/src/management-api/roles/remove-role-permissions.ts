import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type RemoveRolePermissionsParams = Management.DeleteRolePermissionsRequestContent;

// https://auth0.com/docs/api/management/v2/roles/delete-role-permission-assignment
//
// A DELETE with a body - the API's own documented shape for this endpoint (the pairs to revoke
// are the request content, not a query/path param). api-client.ts's request() attaches a body
// regardless of method, so this needs no special handling there.
export function buildRemoveRolePermissionsRequest(
  id: string,
  params: RemoveRolePermissionsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:roles"], scopes);
  return {
    method: "DELETE",
    path: `/roles/${encodeURIComponent(id)}/permissions`,
    body: params,
  };
}
