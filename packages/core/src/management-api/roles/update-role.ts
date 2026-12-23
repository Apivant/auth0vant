import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateRoleParams = Management.UpdateRoleRequestContent;
export type Role = Management.Role;

// Fields a pulled/copied role record has that UpdateRoleRequestContent doesn't accept at all -
// confirmed by diffing the two SDK types directly: id is server-assigned, and type/owner_id are
// both immutable once a role is created (UpdateRoleRequestContent only ever accepts
// name/description). `permissions` is also stripped here - see create-role.ts's own comment on
// why a role's permissions never go through this call.
const STRIPPED_UPDATE_FIELDS = ["id", "type", "owner_id", "permissions"] as const;

// https://auth0.com/docs/api/management/v2/roles/patch-roles-by-id
export function buildUpdateRoleRequest(
  id: string,
  params: UpdateRoleParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:roles"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-role"
  );

  return {
    method: "PATCH",
    path: `/roles/${encodeURIComponent(id)}`,
    body,
  };
}
