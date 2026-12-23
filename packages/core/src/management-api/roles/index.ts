import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAll } from "../pagination.js";
import { buildGetRoleRequest } from "./get-role.js";
import { buildListRolesRequest } from "./list-roles.js";
import type { ListRolesParams } from "./list-roles.js";
import { buildCreateRoleRequest } from "./create-role.js";
import type { CreateRoleParams } from "./create-role.js";
import { buildUpdateRoleRequest } from "./update-role.js";
import type { UpdateRoleParams } from "./update-role.js";
import { buildDeleteRoleRequest } from "./delete-role.js";
import { buildGetRolePermissionsRequest } from "./get-role-permissions.js";
import type { GetRolePermissionsParams, RolePermission } from "./get-role-permissions.js";
import { buildAddRolePermissionsRequest } from "./add-role-permissions.js";
import type { AddRolePermissionsParams } from "./add-role-permissions.js";
import { buildRemoveRolePermissionsRequest } from "./remove-role-permissions.js";
import type { RemoveRolePermissionsParams } from "./remove-role-permissions.js";

export { buildGetRoleRequest } from "./get-role.js";
export { buildListRolesRequest } from "./list-roles.js";
export type { ListRolesParams } from "./list-roles.js";
export { buildCreateRoleRequest } from "./create-role.js";
export type { CreateRoleParams } from "./create-role.js";
export { buildUpdateRoleRequest } from "./update-role.js";
export type { UpdateRoleParams } from "./update-role.js";
export { buildDeleteRoleRequest } from "./delete-role.js";
export { buildGetRolePermissionsRequest } from "./get-role-permissions.js";
export type { GetRolePermissionsParams, RolePermission } from "./get-role-permissions.js";
export { buildAddRolePermissionsRequest } from "./add-role-permissions.js";
export type { AddRolePermissionsParams } from "./add-role-permissions.js";
export { buildRemoveRolePermissionsRequest } from "./remove-role-permissions.js";
export type { RemoveRolePermissionsParams } from "./remove-role-permissions.js";

export type Role = Management.Role;

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

export type ListAllRolesParams = Omit<ListRolesParams, "page" | "include_totals">;
export type ListAllRolePermissionsParams = Omit<
  GetRolePermissionsParams,
  "page" | "include_totals"
>;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createRolesNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    // Carries no `permissions` at all - a role's permissions live exclusively behind
    // getPermissions below (see get-role-permissions.ts's own comment); rolesEntity.ts is the one
    // place that actually merges them onto a record.
    get: async (id: string, scopes = defaultScopes) =>
      client.request<Role>(buildGetRoleRequest(id, scopes)),
    list: async (params?: ListAllRolesParams, scopes = defaultScopes): Promise<Role[]> =>
      paginateAll<Role>(
        (pageParams) =>
          client.request<Role[]>(
            buildListRolesRequest({ ...params, ...pageParams }, scopes)
          ),
        { perPage: params?.per_page ?? undefined }
      ),
    create: async (params: CreateRoleParams, scopes = defaultScopes) =>
      client.request<Role>(buildCreateRoleRequest(params, scopes)),
    update: async (id: string, params: UpdateRoleParams, scopes = defaultScopes) =>
      client.request<Role>(buildUpdateRoleRequest(id, params, scopes)),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteRoleRequest(id, scopes)),
    // The real, authoritative list of permissions this role grants - always fetches every page
    // (same posture as list() above).
    getPermissions: async (
      id: string,
      params?: ListAllRolePermissionsParams,
      scopes = defaultScopes
    ): Promise<RolePermission[]> =>
      paginateAll<RolePermission>(
        (pageParams) =>
          client.request<RolePermission[]>(
            buildGetRolePermissionsRequest(id, { ...params, ...pageParams }, scopes)
          ),
        { perPage: params?.per_page ?? undefined }
      ),
    addPermissions: async (
      id: string,
      params: AddRolePermissionsParams,
      scopes = defaultScopes
    ): Promise<void> =>
      client.request<void>(buildAddRolePermissionsRequest(id, params, scopes)),
    removePermissions: async (
      id: string,
      params: RemoveRolePermissionsParams,
      scopes = defaultScopes
    ): Promise<void> =>
      client.request<void>(buildRemoveRolePermissionsRequest(id, params, scopes)),
  };
}
