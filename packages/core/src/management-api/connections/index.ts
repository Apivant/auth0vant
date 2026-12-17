import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAllCheckpoint } from "../pagination.js";
import type { CheckpointPage } from "../pagination.js";
import { buildGetConnectionRequest } from "./get-connection.js";
import type { GetConnectionParams } from "./get-connection.js";
import { buildListConnectionsRequest } from "./list-connections.js";
import type { ListConnectionsParams, ConnectionForList } from "./list-connections.js";
import { buildCreateConnectionRequest } from "./create-connection.js";
import type { CreateConnectionParams } from "./create-connection.js";
import { buildUpdateConnectionRequest } from "./update-connection.js";
import type { UpdateConnectionParams } from "./update-connection.js";
import { buildDeleteConnectionRequest } from "./delete-connection.js";
import { buildGetConnectionClientsRequest } from "./get-connection-clients.js";
import type {
  GetConnectionClientsParams,
  ConnectionEnabledClient,
} from "./get-connection-clients.js";
import { buildUpdateConnectionClientsRequest } from "./update-connection-clients.js";
import type { UpdateConnectionClientsParams } from "./update-connection-clients.js";

export { buildGetConnectionRequest } from "./get-connection.js";
export type { GetConnectionParams } from "./get-connection.js";
export { buildListConnectionsRequest } from "./list-connections.js";
export type { ListConnectionsParams, ConnectionForList } from "./list-connections.js";
export { buildCreateConnectionRequest } from "./create-connection.js";
export type { CreateConnectionParams } from "./create-connection.js";
export { buildUpdateConnectionRequest } from "./update-connection.js";
export type { UpdateConnectionParams } from "./update-connection.js";
export { buildDeleteConnectionRequest } from "./delete-connection.js";
export { buildGetConnectionClientsRequest } from "./get-connection-clients.js";
export type {
  GetConnectionClientsParams,
  ConnectionEnabledClient,
} from "./get-connection-clients.js";
export { buildUpdateConnectionClientsRequest } from "./update-connection-clients.js";
export type { UpdateConnectionClientsParams } from "./update-connection-clients.js";

export type Connection = Management.GetConnectionResponseContent;

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

// list() always fetches every connection, so `from` (the pagination cursor) isn't a meaningful
// caller input - it's managed internally by paginateAllCheckpoint. `take`/`strategy` still are,
// same as client-grants/index.ts keeps `take`.
export type ListAllConnectionsParams = Omit<ListConnectionsParams, "from">;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createConnectionsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    // Neither this nor list() below ever carries a reliable `enabled_clients` - confirmed against
    // a real tenant (2026-12-17), not just the SDK's own "deprecated" doc comment. Callers get it
    // via getEnabledClients below instead - see connectionsEntity.ts, which is the one place that
    // actually merges it onto a record.
    get: async (id: string, params?: GetConnectionParams, scopes = defaultScopes) =>
      client.request<Connection>(buildGetConnectionRequest(id, params, scopes)),
    list: async (
      params?: ListAllConnectionsParams,
      scopes = defaultScopes
    ): Promise<ConnectionForList[]> =>
      paginateAllCheckpoint<ConnectionForList>(
        async (pageParams): Promise<CheckpointPage<ConnectionForList>> => {
          // Every page request here always includes `take`, which switches the API's own
          // response from a bare array to this `{ next?, connections? }` envelope - same shape
          // client-grants' own list() already confirmed against a real tenant.
          const response =
            await client.request<Management.ListConnectionsCheckpointPaginatedResponseContent>(
              buildListConnectionsRequest({ ...params, ...pageParams }, scopes)
            );
          return { items: response.connections ?? [], next: response.next };
        },
        { take: params?.take ?? undefined }
      ),
    create: async (params: CreateConnectionParams, scopes = defaultScopes) =>
      client.request<Connection>(buildCreateConnectionRequest(params, scopes)),
    update: async (id: string, params: UpdateConnectionParams, scopes = defaultScopes) =>
      client.request<Connection>(buildUpdateConnectionRequest(id, params, scopes)),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteConnectionRequest(id, scopes)),
    // The real, non-deprecated way to read which clients a connection is enabled for. Always
    // fetches every page (same posture as list() above) - a connection with more enabled clients
    // than fit on one page is the whole reason this paginates at all.
    getEnabledClients: async (
      id: string,
      params?: Omit<GetConnectionClientsParams, "from">,
      scopes = defaultScopes
    ): Promise<ConnectionEnabledClient[]> =>
      paginateAllCheckpoint<ConnectionEnabledClient>(
        async (pageParams): Promise<CheckpointPage<ConnectionEnabledClient>> => {
          const response =
            await client.request<Management.GetConnectionEnabledClientsResponseContent>(
              buildGetConnectionClientsRequest(id, { ...params, ...pageParams }, scopes)
            );
          return { items: response.clients ?? [], next: response.next };
        },
        { take: params?.take ?? undefined }
      ),
    // One PATCH call, one page of the diff - the API's own 50-entries-per-call limit isn't
    // enforced here (see update-connection-clients.ts's own comment); chunking a larger diff is
    // connectionsEntity.ts's job, not this thin per-endpoint wrapper's.
    updateEnabledClients: async (
      id: string,
      params: UpdateConnectionClientsParams,
      scopes = defaultScopes
    ): Promise<void> =>
      client.request<void>(buildUpdateConnectionClientsRequest(id, params, scopes)),
  };
}
