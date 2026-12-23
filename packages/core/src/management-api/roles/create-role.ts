import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateRoleParams = Management.CreateRoleRequestContent;
export type Role = Management.Role;

// Fields a pulled/copied role record has (Role's own shape) that CreateRoleRequestContent doesn't
// accept - confirmed by diffing the two SDK types directly: id is server-assigned. `permissions`
// is also stripped here, even though the type technically doesn't even carry it in either
// direction - a role's permissions are read/written exclusively through the dedicated
// /roles/{id}/permissions endpoint instead (see rolesEntity.ts's own syncRolePermissions), same
// reasoning as connections' enabled_clients (see create-connection.ts's own comment).
const STRIPPED_CREATE_FIELDS = ["id", "permissions"] as const;

// https://auth0.com/docs/api/management/v2/roles/post-roles
export function buildCreateRoleRequest(
  params: CreateRoleParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:roles"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-role"
  );

  return {
    method: "POST",
    path: "/roles",
    body,
  };
}
