import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type FlowVaultConnection = Management.GetFlowsVaultConnectionResponseContent;

// https://auth0.com/docs/api/management/v2/flows/get-flows-vault-connections-by-id
export function buildGetFlowVaultConnectionRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:flows_vault_connections"], scopes);
  return {
    method: "GET",
    path: `/flows/vault/connections/${encodeURIComponent(id)}`,
  };
}
