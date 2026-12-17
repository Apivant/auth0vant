import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type GetFlowParams = Management.GetFlowRequestParameters;
export type Flow = Management.GetFlowResponseContent;

// https://auth0.com/docs/api/management/v2/flows/get-flows-by-id
export function buildGetFlowRequest(
  id: string,
  params?: GetFlowParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:flows"], scopes);
  return {
    method: "GET",
    path: `/flows/${encodeURIComponent(id)}`,
    query: params,
  };
}
