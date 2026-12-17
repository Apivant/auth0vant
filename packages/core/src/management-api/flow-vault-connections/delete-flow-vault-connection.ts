import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/flows/delete-flows-vault-connections-by-id
//
// No is_system-style guard here, unlike resource-servers' own delete - a vault connection has no
// built-in/undeletable records. The real cross-entity constraint (a flow still referencing this
// connection) is enforced one layer up instead - see
// packages/tenant-config/src/deleteEntity.ts's own assertNoFlowReferencesConnection and
// agents/plans/021.
export function buildDeleteFlowVaultConnectionRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:flows_vault_connections"], scopes);
  return {
    method: "DELETE",
    path: `/flows/vault/connections/${encodeURIComponent(id)}`,
  };
}
