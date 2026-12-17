import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaPushSelectedProviderRequest } from "./get-push-selected-provider.js";
import { buildUpdateMfaPushSelectedProviderRequest } from "./update-push-selected-provider.js";
import type { UpdateMfaPushSelectedProviderParams } from "./update-push-selected-provider.js";

export type { UpdateMfaPushSelectedProviderParams } from "./update-push-selected-provider.js";

export function createMfaPushSelectedProviderNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetMfaPushSelectedProviderRequest(scopes)
      ),
    update: async (
      params: UpdateMfaPushSelectedProviderParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaPushSelectedProviderRequest(params, scopes)
      ),
  };
}
