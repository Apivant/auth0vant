import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaPushApnsProviderRequest } from "./get-push-apns-provider.js";
import { buildUpdateMfaPushApnsProviderRequest } from "./update-push-apns-provider.js";
import type { UpdateMfaPushApnsProviderParams } from "./update-push-apns-provider.js";

export type { UpdateMfaPushApnsProviderParams } from "./update-push-apns-provider.js";

export function createMfaPushApnsProviderNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetMfaPushApnsProviderRequest(scopes)),
    update: async (
      params: UpdateMfaPushApnsProviderParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaPushApnsProviderRequest(params, scopes)
      ),
  };
}
