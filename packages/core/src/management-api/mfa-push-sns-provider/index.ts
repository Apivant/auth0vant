import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaPushSnsProviderRequest } from "./get-push-sns-provider.js";
import { buildUpdateMfaPushSnsProviderRequest } from "./update-push-sns-provider.js";
import type { UpdateMfaPushSnsProviderParams } from "./update-push-sns-provider.js";

export type { UpdateMfaPushSnsProviderParams } from "./update-push-sns-provider.js";

export function createMfaPushSnsProviderNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetMfaPushSnsProviderRequest(scopes)),
    update: async (
      params: UpdateMfaPushSnsProviderParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaPushSnsProviderRequest(params, scopes)
      ),
  };
}
