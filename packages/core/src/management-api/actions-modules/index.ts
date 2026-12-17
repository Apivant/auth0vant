import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAll } from "../pagination.js";
import { stripFields } from "../stripFields.js";
import { buildGetActionModuleRequest } from "./get-action-module.js";
import { buildListActionModulesRequest } from "./list-action-modules.js";
import type { ListActionModulesParams } from "./list-action-modules.js";
import { buildCreateActionModuleRequest } from "./create-action-module.js";
import type { CreateActionModuleParams } from "./create-action-module.js";
import { buildUpdateActionModuleRequest } from "./update-action-module.js";
import type { UpdateActionModuleParams } from "./update-action-module.js";
import { buildDeleteActionModuleRequest } from "./delete-action-module.js";
import { buildPublishActionModuleVersionRequest } from "./publish-action-module-version.js";
import { buildListActionModuleVersionsRequest } from "./list-action-module-versions.js";
import type { ListActionModuleVersionsParams } from "./list-action-module-versions.js";
import { ACTION_MODULE_EXPORT_EXCLUDED_FIELDS } from "./exportFields.js";

export { buildGetActionModuleRequest } from "./get-action-module.js";
export { buildListActionModulesRequest } from "./list-action-modules.js";
export type {
  ActionModule,
  ListActionModulesParams,
  ListActionModulesResponse,
} from "./list-action-modules.js";
export { buildCreateActionModuleRequest } from "./create-action-module.js";
export type { CreateActionModuleParams } from "./create-action-module.js";
export { buildUpdateActionModuleRequest } from "./update-action-module.js";
export type { UpdateActionModuleParams } from "./update-action-module.js";
export { buildDeleteActionModuleRequest } from "./delete-action-module.js";
export { buildPublishActionModuleVersionRequest } from "./publish-action-module-version.js";
export { buildListActionModuleVersionsRequest } from "./list-action-module-versions.js";
export type {
  ActionModuleVersion,
  ListActionModuleVersionsParams,
  ListActionModuleVersionsResponse,
} from "./list-action-module-versions.js";

// Action Modules are a standard collection resource, identified by id - not a tenant-wide
// singleton.
export const identifierField = "id";
export const isSingleton = false;

// list() always fetches every module, so pagination-control params aren't meaningful caller
// inputs - page is managed internally by paginateAll.
export type ListAllActionModulesParams = Omit<ListActionModulesParams, "page">;

// Strips fields that never belong in a local config file - see exportFields.ts for why. Applied
// on every get/list/create/update response, same as clients' stripExportFields.
//
// Unlike Management.Client, none of this entity's SDK response types carry a catch-all index
// signature, so get/list/create/update deal in Record<string, unknown> directly rather than the
// named Management.*ResponseContent types - this entity's module.* consumers (and
// packages/tenant-config's EntityDefinition) already treat every record as Record<string, unknown>
// regardless, so nothing downstream loses anything by this being the return type here too.
function stripExportFields(
  actionModule: Record<string, unknown>
): Record<string, unknown> {
  return stripFields(
    actionModule,
    ACTION_MODULE_EXPORT_EXCLUDED_FIELDS,
    "action-modules",
    "doesn't belong in local config"
  );
}

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the pattern
// (including what `defaultScopes` is for) and ../requireScopes.ts for the mechanism.
export function createActionModulesNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, scopes = defaultScopes): Promise<Record<string, unknown>> =>
      stripExportFields(
        await client.request<Record<string, unknown>>(
          buildGetActionModuleRequest(id, scopes)
        )
      ),
    list: async (
      params?: ListAllActionModulesParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>[]> => {
      const modules = await paginateAll<Record<string, unknown>>(
        async (pageParams) => {
          const response = await client.request<{ modules?: Record<string, unknown>[] }>(
            buildListActionModulesRequest({ ...params, ...pageParams }, scopes)
          );
          return response.modules ?? [];
        },
        { perPage: params?.per_page ?? undefined }
      );
      return modules.map(stripExportFields);
    },
    create: async (
      params: CreateActionModuleParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      stripExportFields(
        await client.request<Record<string, unknown>>(
          buildCreateActionModuleRequest(params, scopes)
        )
      ),
    update: async (
      id: string,
      params: UpdateActionModuleParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      stripExportFields(
        await client.request<Record<string, unknown>>(
          buildUpdateActionModuleRequest(id, params, scopes)
        )
      ),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteActionModuleRequest(id, scopes)),
    // Publishes the module's current draft as a new immutable version - a distinct operation from
    // create/update, with no field-stripping of its own (its response is a version receipt, not
    // the module record that gets written to local config). See
    // publish-action-module-version.ts for why this exists as its own call.
    publishVersion: async (id: string, scopes = defaultScopes) =>
      client.request<Management.CreateActionModuleVersionResponseContent>(
        buildPublishActionModuleVersionRequest(id, scopes)
      ),
    // Lists every published version of one module - never written to local config itself (no
    // field-stripping, same reasoning as publishVersion's own receipt), only used in-memory to
    // resolve an action's module_name/module_version_number to the real module_id/
    // module_version_id a create/update call needs - see
    // packages/tenant-config/src/resolveActionModuleReferences.ts.
    listVersions: async (
      id: string,
      params?: Omit<ListActionModuleVersionsParams, "page">,
      scopes = defaultScopes
    ) =>
      paginateAll<Management.ActionModuleVersion>(
        async (pageParams) => {
          const response = await client.request<{
            versions?: Management.ActionModuleVersion[];
          }>(
            buildListActionModuleVersionsRequest(id, { ...params, ...pageParams }, scopes)
          );
          return response.versions ?? [];
        },
        { perPage: params?.per_page ?? undefined }
      ),
  };
}
