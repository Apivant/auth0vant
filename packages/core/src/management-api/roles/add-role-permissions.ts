import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type AddRolePermissionsParams = Management.AddRolePermissionsRequestContent;

// https://auth0.com/docs/api/management/v2/roles/post-role-permission-assignment
//
// Additive only - grants exactly the resource_server_identifier/permission_name pairs listed,
// leaving every permission the role already has untouched. Diffing against what the role
// currently grants (so a permission removed locally actually gets revoked) is rolesEntity.ts's
// own syncRolePermissions job, not this thin per-endpoint wrapper's - see
// remove-role-permissions.ts for the other half of that diff.
export function buildAddRolePermissionsRequest(
  id: string,
  params: AddRolePermissionsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:roles"], scopes);
  return {
    method: "POST",
    path: `/roles/${encodeURIComponent(id)}/permissions`,
    body: params,
  };
}
