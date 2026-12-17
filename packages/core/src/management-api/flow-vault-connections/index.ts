import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAll } from "../pagination.js";
import { buildGetFlowVaultConnectionRequest } from "./get-flow-vault-connection.js";
import { buildListFlowVaultConnectionsRequest } from "./list-flow-vault-connections.js";
import type {
  FlowVaultConnectionSummary,
  ListFlowVaultConnectionsParams,
} from "./list-flow-vault-connections.js";
import { buildCreateFlowVaultConnectionRequest } from "./create-flow-vault-connection.js";
import type { CreateFlowVaultConnectionParams } from "./create-flow-vault-connection.js";
import { buildUpdateFlowVaultConnectionRequest } from "./update-flow-vault-connection.js";
import type { UpdateFlowVaultConnectionParams } from "./update-flow-vault-connection.js";
import { buildDeleteFlowVaultConnectionRequest } from "./delete-flow-vault-connection.js";

export { buildGetFlowVaultConnectionRequest } from "./get-flow-vault-connection.js";
export { buildListFlowVaultConnectionsRequest } from "./list-flow-vault-connections.js";
export type {
  FlowVaultConnectionSummary,
  ListFlowVaultConnectionsParams,
} from "./list-flow-vault-connections.js";
export { buildCreateFlowVaultConnectionRequest } from "./create-flow-vault-connection.js";
export type { CreateFlowVaultConnectionParams } from "./create-flow-vault-connection.js";
export { buildUpdateFlowVaultConnectionRequest } from "./update-flow-vault-connection.js";
export type { UpdateFlowVaultConnectionParams } from "./update-flow-vault-connection.js";
export { buildDeleteFlowVaultConnectionRequest } from "./delete-flow-vault-connection.js";

// The get/create/update response shape - includes `environment`, unlike list()'s own
// FlowVaultConnectionSummary (see ../README.md). Never includes `setup` - write-only on every
// response, confirmed against the SDK's own types.
export type FlowVaultConnection = Management.GetFlowsVaultConnectionResponseContent;

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

export type ListAllFlowVaultConnectionsParams = Omit<
  ListFlowVaultConnectionsParams,
  "page" | "include_totals"
>;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createFlowVaultConnectionsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, scopes = defaultScopes) =>
      client.request<FlowVaultConnection>(buildGetFlowVaultConnectionRequest(id, scopes)),
    // Returns FlowVaultConnectionSummary, not the fuller FlowVaultConnection get/create/update
    // return - the list endpoint itself never includes `environment` (see ../README.md). A bulk
    // pull writes this thinner shape to disk; `pull --file` re-fetches the full record via get().
    list: async (
      params?: ListAllFlowVaultConnectionsParams,
      scopes = defaultScopes
    ): Promise<FlowVaultConnectionSummary[]> =>
      paginateAll<FlowVaultConnectionSummary>(
        (pageParams) =>
          client.request<FlowVaultConnectionSummary[]>(
            buildListFlowVaultConnectionsRequest({ ...params, ...pageParams }, scopes)
          ),
        { perPage: params?.per_page ?? undefined }
      ),
    create: async (params: CreateFlowVaultConnectionParams, scopes = defaultScopes) =>
      client.request<FlowVaultConnection>(
        buildCreateFlowVaultConnectionRequest(params, scopes)
      ),
    update: async (
      id: string,
      params: UpdateFlowVaultConnectionParams,
      scopes = defaultScopes
    ) =>
      client.request<FlowVaultConnection>(
        buildUpdateFlowVaultConnectionRequest(id, params, scopes)
      ),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteFlowVaultConnectionRequest(id, scopes)),
  };
}
