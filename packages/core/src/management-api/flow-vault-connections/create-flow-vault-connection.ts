import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateFlowVaultConnectionParams =
  Management.CreateFlowsVaultConnectionRequestContent;
export type FlowVaultConnection = Management.GetFlowsVaultConnectionResponseContent;

// Fields a pulled/copied vault connection record has (FlowVaultConnection's own shape) that no
// app_id's create variant accepts - confirmed by diffing against every one of
// CreateFlowsVaultConnectionRequestContent's 20 app_id-specific interfaces directly: none of them
// has an id/environment/account_name/ready/created_at/updated_at/refreshed_at/fingerprint field,
// only `name`/`app_id`/`setup`.
const STRIPPED_CREATE_FIELDS = [
  "id",
  "environment",
  "account_name",
  "ready",
  "created_at",
  "updated_at",
  "refreshed_at",
  "fingerprint",
] as const;

// https://auth0.com/docs/api/management/v2/flows/post-flows-vault-connections
export function buildCreateFlowVaultConnectionRequest(
  params: CreateFlowVaultConnectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:flows_vault_connections"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-flow-vault-connection"
  );

  return {
    method: "POST",
    path: "/flows/vault/connections",
    body,
  };
}
