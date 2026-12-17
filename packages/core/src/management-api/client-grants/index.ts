import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAllCheckpoint } from "../pagination.js";
import type { CheckpointPage } from "../pagination.js";
import { buildGetClientGrantRequest } from "./get-client-grant.js";
import { buildListClientGrantsRequest } from "./list-client-grants.js";
import type { ListClientGrantsParams } from "./list-client-grants.js";
import { buildCreateClientGrantRequest } from "./create-client-grant.js";
import type { CreateClientGrantParams } from "./create-client-grant.js";
import { buildUpdateClientGrantRequest } from "./update-client-grant.js";
import type { UpdateClientGrantParams } from "./update-client-grant.js";
import { buildDeleteClientGrantRequest } from "./delete-client-grant.js";

export { buildGetClientGrantRequest } from "./get-client-grant.js";
export { buildListClientGrantsRequest } from "./list-client-grants.js";
export type { ListClientGrantsParams } from "./list-client-grants.js";
export { buildCreateClientGrantRequest } from "./create-client-grant.js";
export type { CreateClientGrantParams } from "./create-client-grant.js";
export { buildUpdateClientGrantRequest } from "./update-client-grant.js";
export type { UpdateClientGrantParams } from "./update-client-grant.js";
export { buildDeleteClientGrantRequest } from "./delete-client-grant.js";

export type ClientGrant = Management.ClientGrantResponseContent;

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

// list() always fetches every client grant, so `from` (the pagination cursor) isn't a meaningful
// caller input - it's managed internally by paginateAllCheckpoint. `take` (the per-page size)
// still is, same as clients/index.ts keeps per_page - it only affects how many requests get made
// to fetch everything, not what's returned.
export type ListAllClientGrantsParams = Omit<ListClientGrantsParams, "from">;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createClientGrantsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, scopes = defaultScopes) =>
      client.request<ClientGrant>(buildGetClientGrantRequest(id, scopes)),
    list: async (
      params?: ListAllClientGrantsParams,
      scopes = defaultScopes
    ): Promise<ClientGrant[]> =>
      paginateAllCheckpoint<ClientGrant>(
        async (pageParams): Promise<CheckpointPage<ClientGrant>> => {
          // Every page request here always includes `take`, which switches the API's own
          // response from a bare array to this `{ next?, client_grants? }` envelope - confirmed
          // against a real tenant, not assumed from the request-side types alone.
          const response =
            await client.request<Management.ListClientGrantPaginatedResponseContent>(
              buildListClientGrantsRequest({ ...params, ...pageParams }, scopes)
            );
          return { items: response.client_grants ?? [], next: response.next };
        },
        { take: params?.take ?? undefined }
      ),
    create: async (params: CreateClientGrantParams, scopes = defaultScopes) =>
      client.request<ClientGrant>(buildCreateClientGrantRequest(params, scopes)),
    // The `is_system` extension is real here, not just plumbing - buildUpdateClientGrantRequest
    // refuses the whole call when it's true (see that file's own comment).
    update: async (
      id: string,
      params: UpdateClientGrantParams & { is_system?: boolean },
      scopes = defaultScopes
    ) => client.request<ClientGrant>(buildUpdateClientGrantRequest(id, params, scopes)),
    // A system grant (is_system: true - created by Auth0 itself, e.g. the grant backing this
    // project's own Management API access) "cannot be ... deleted directly" per the SDK's own doc
    // comment - the API rejects it regardless of local config, same reasoning as
    // resource-servers' own delete guard. A delete call only ever gets an id, so this fetches the
    // live record first to find out - a second request, but one that only ever runs right before
    // a delete, not on every call.
    delete: async (id: string, scopes = defaultScopes) => {
      const current = await client.request<ClientGrant>(
        buildGetClientGrantRequest(id, scopes)
      );
      if (current.is_system === true) {
        throw new Error(
          `Client grant "${id}" is created by Auth0 itself and can't be deleted through this ` +
            `endpoint.`
        );
      }
      return client.request<void>(buildDeleteClientGrantRequest(id, scopes));
    },
  };
}
