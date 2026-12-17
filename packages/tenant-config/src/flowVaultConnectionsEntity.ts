import type {
  CreateFlowVaultConnectionParams,
  UpdateFlowVaultConnectionParams,
} from "auth0vant/packages/core/src/management-api/flow-vault-connections/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// `setup` is fully write-only (confirmed against the SDK's own types - see
// management-api/flow-vault-connections/README.md) - none of get/create/update ever echoes it
// back. Writing an API response straight to disk (the normal push/import flow) would silently
// drop whatever `setup` the local file had, even though the write that just ran means it's
// genuinely still set on the tenant - so it's restored into the response here before that
// response gets written back, same shape as phoneProviderEntity.ts's own
// `{ ...response, credentials }` restoration (there, the field is dropped from every response
// type too, not just masked).
function restoreSetup(
  response: Record<string, unknown>,
  body: Record<string, unknown>
): Record<string, unknown> {
  return "setup" in body ? { ...response, setup: body.setup } : response;
}

export async function createFlowVaultConnectionRecord(
  api: Auth0ManagementApiClient,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const response = await api.flowVaultConnections.create(
    body as unknown as CreateFlowVaultConnectionParams
  );
  return restoreSetup(response as unknown as Record<string, unknown>, body);
}

export async function updateFlowVaultConnectionRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const response = await api.flowVaultConnections.update(
    id,
    body as unknown as UpdateFlowVaultConnectionParams
  );
  return restoreSetup(response as unknown as Record<string, unknown>, body);
}
