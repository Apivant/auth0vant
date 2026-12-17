import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAll } from "../pagination.js";
import { buildGetFlowRequest } from "./get-flow.js";
import type { GetFlowParams } from "./get-flow.js";
import { buildListFlowsRequest } from "./list-flows.js";
import type { FlowSummary, ListFlowsParams } from "./list-flows.js";
import { buildCreateFlowRequest } from "./create-flow.js";
import type { CreateFlowParams } from "./create-flow.js";
import { buildUpdateFlowRequest } from "./update-flow.js";
import type { UpdateFlowParams } from "./update-flow.js";
import { buildDeleteFlowRequest } from "./delete-flow.js";

export { buildGetFlowRequest } from "./get-flow.js";
export type { GetFlowParams } from "./get-flow.js";
export { buildListFlowsRequest } from "./list-flows.js";
export type { FlowSummary, ListFlowsParams } from "./list-flows.js";
export { buildCreateFlowRequest } from "./create-flow.js";
export type { CreateFlowParams } from "./create-flow.js";
export { buildUpdateFlowRequest } from "./update-flow.js";
export type { UpdateFlowParams } from "./update-flow.js";
export { buildDeleteFlowRequest } from "./delete-flow.js";

// The get/create/update response shape - includes `actions`. list() also returns this full shape
// now (expanded from the list endpoint's own thinner FlowSummary - see this namespace's own
// list() for why).
export type Flow = Management.GetFlowResponseContent;

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

export type ListAllFlowsParams = Omit<ListFlowsParams, "page" | "include_totals">;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createFlowsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, params?: GetFlowParams, scopes = defaultScopes) =>
      client.request<Flow>(buildGetFlowRequest(id, params, scopes)),
    // GET /flows itself only ever returns FlowSummary - missing `actions` entirely, which is the
    // flow's whole actual behavior. Ported from auth0-deploy-cli's own FlowsHandler.getFlows,
    // which does the same list-then-get expansion for exactly this reason (confirmed against its
    // real source) - a bulk pull has to see this full shape too, or it silently writes a flow
    // with no actions at all to every local file.
    list: async (
      params?: ListAllFlowsParams,
      scopes = defaultScopes
    ): Promise<Flow[]> => {
      const summaries = await paginateAll<FlowSummary>(
        (pageParams) =>
          client.request<FlowSummary[]>(
            buildListFlowsRequest({ ...params, ...pageParams }, scopes)
          ),
        { perPage: params?.per_page ?? undefined }
      );

      const flows: Flow[] = [];
      for (const summary of summaries) {
        flows.push(
          await client.request<Flow>(buildGetFlowRequest(summary.id, undefined, scopes))
        );
      }
      return flows;
    },
    create: async (params: CreateFlowParams, scopes = defaultScopes) =>
      client.request<Flow>(buildCreateFlowRequest(params, scopes)),
    update: async (id: string, params: UpdateFlowParams, scopes = defaultScopes) =>
      client.request<Flow>(buildUpdateFlowRequest(id, params, scopes)),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteFlowRequest(id, scopes)),
  };
}
