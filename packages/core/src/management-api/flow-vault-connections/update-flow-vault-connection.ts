import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateFlowVaultConnectionParams =
  Management.UpdateFlowsVaultConnectionRequestContent;
export type FlowVaultConnection = Management.GetFlowsVaultConnectionResponseContent;

// UpdateFlowsVaultConnectionRequestContent only accepts `name`/`setup` - confirmed against the
// SDK's own type, which (unlike create) isn't app_id-specific. `app_id` itself is immutable once
// set (there's no app_id-less variant of update at all), and every other field a pulled/copied
// record has is server-assigned.
const STRIPPED_UPDATE_FIELDS = [
  "id",
  "app_id",
  "environment",
  "account_name",
  "ready",
  "created_at",
  "updated_at",
  "refreshed_at",
  "fingerprint",
] as const;

// https://auth0.com/docs/api/management/v2/flows/patch-flows-vault-connections-by-id
export function buildUpdateFlowVaultConnectionRequest(
  id: string,
  params: UpdateFlowVaultConnectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:flows_vault_connections"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-flow-vault-connection"
  );

  return {
    method: "PATCH",
    path: `/flows/vault/connections/${encodeURIComponent(id)}`,
    body,
  };
}
