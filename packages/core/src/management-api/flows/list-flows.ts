import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListFlowsParams = Management.ListFlowsRequestParameters;
export type FlowSummary = Management.FlowSummary;

// https://auth0.com/docs/api/management/v2/flows/get-flows
//
// Returns FlowSummary, not the fuller Flow get/create/update return - the list endpoint itself
// never includes `actions` (see ../README.md).
export function buildListFlowsRequest(
  params?: ListFlowsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:flows"], scopes);
  return {
    method: "GET",
    path: "/flows",
    query: params,
  };
}
