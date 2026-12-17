import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAll } from "../pagination.js";
import { buildGetResourceServerRequest } from "./get-resource-server.js";
import type { GetResourceServerParams } from "./get-resource-server.js";
import { buildListResourceServersRequest } from "./list-resource-servers.js";
import type { ListResourceServersParams } from "./list-resource-servers.js";
import { buildCreateResourceServerRequest } from "./create-resource-server.js";
import type { CreateResourceServerParams } from "./create-resource-server.js";
import { buildUpdateResourceServerRequest } from "./update-resource-server.js";
import type { UpdateResourceServerParams } from "./update-resource-server.js";
import { buildDeleteResourceServerRequest } from "./delete-resource-server.js";

export { buildGetResourceServerRequest } from "./get-resource-server.js";
export type { GetResourceServerParams } from "./get-resource-server.js";
export { buildListResourceServersRequest } from "./list-resource-servers.js";
export type { ListResourceServersParams } from "./list-resource-servers.js";
export { buildCreateResourceServerRequest } from "./create-resource-server.js";
export type { CreateResourceServerParams } from "./create-resource-server.js";
export { buildUpdateResourceServerRequest } from "./update-resource-server.js";
export type { UpdateResourceServerParams } from "./update-resource-server.js";
export { buildDeleteResourceServerRequest } from "./delete-resource-server.js";

export type ResourceServer = Management.ResourceServer;

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

export type ListAllResourceServersParams = Omit<
  ListResourceServersParams,
  "page" | "include_totals"
>;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createResourceServersNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  const get = async (
    id: string,
    params?: GetResourceServerParams,
    scopes = defaultScopes
  ) => client.request<ResourceServer>(buildGetResourceServerRequest(id, params, scopes));

  return {
    get,
    list: async (
      params?: ListAllResourceServersParams,
      scopes = defaultScopes
    ): Promise<ResourceServer[]> =>
      paginateAll<ResourceServer>(
        (pageParams) =>
          client.request<ResourceServer[]>(
            buildListResourceServersRequest({ ...params, ...pageParams }, scopes)
          ),
        { perPage: params?.per_page ?? undefined }
      ),
    create: async (params: CreateResourceServerParams, scopes = defaultScopes) =>
      client.request<ResourceServer>(buildCreateResourceServerRequest(params, scopes)),
    // The `is_system` extension is real here, not just plumbing - buildUpdateResourceServerRequest
    // branches its whole field-restriction behavior on it (see that file's own comment), so this
    // signature says so explicitly rather than silently relying on whatever shape a caller's
    // `unknown` cast happens to produce.
    update: async (
      id: string,
      params: UpdateResourceServerParams & { is_system?: boolean },
      scopes = defaultScopes
    ) =>
      client.request<ResourceServer>(
        buildUpdateResourceServerRequest(id, params, scopes)
      ),
    // Built-in resource servers (is_system: true - the Auth0 Management API, the Auth0 My Account
    // API, and any other Auth0-provisioned API) always exist on every tenant and can't be deleted
    // through this endpoint - the API rejects it regardless of what local config says. Unlike
    // create's own is_system guard (the local file already has the field), a delete call only
    // ever gets an id, so this fetches the live record first to find out - a second request, but
    // one that only ever runs right before a delete, not on every call.
    delete: async (id: string, scopes = defaultScopes) => {
      const current = await get(id, undefined, scopes);
      if (current.is_system === true) {
        throw new Error(
          `Resource server "${current.name}" (${id}) is a built-in API and can't be deleted ` +
            `through this endpoint.`
        );
      }
      return client.request<void>(buildDeleteResourceServerRequest(id, scopes));
    },
  };
}
