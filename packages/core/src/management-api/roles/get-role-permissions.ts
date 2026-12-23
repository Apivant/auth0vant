import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type GetRolePermissionsParams = Management.ListRolePermissionsRequestParameters;
export type RolePermission = Management.PermissionsResponsePayload;

// https://auth0.com/docs/api/management/v2/roles/get-role-permission
//
// The real, authoritative list of permissions a role grants - rolesEntity.ts reads/writes a
// role's permissions exclusively through this and the add/remove endpoints below, never through
// a plain `permissions` field on the role resource itself (there isn't one - Role carries no
// permissions at all, confirmed against the SDK's own type).
export function buildGetRolePermissionsRequest(
  id: string,
  params?: GetRolePermissionsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:roles"], scopes);
  return {
    method: "GET",
    path: `/roles/${encodeURIComponent(id)}/permissions`,
    query: params,
  };
}
