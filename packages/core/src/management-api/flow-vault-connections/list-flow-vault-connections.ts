import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListFlowVaultConnectionsParams =
  Management.ListFlowsVaultConnectionsRequestParameters;
export type FlowVaultConnectionSummary = Management.FlowsVaultConnectionSummary;

// https://auth0.com/docs/api/management/v2/flows/get-flows-vault-connections
//
// Returns a thinner "Summary" shape than get/create/update - notably missing `environment` (see
// ../README.md). Never worth calling directly for a local file's content; list() in index.ts is
// the one place this is used.
export function buildListFlowVaultConnectionsRequest(
  params?: ListFlowVaultConnectionsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:flows_vault_connections"], scopes);
  return {
    method: "GET",
    path: "/flows/vault/connections",
    query: params,
  };
}
