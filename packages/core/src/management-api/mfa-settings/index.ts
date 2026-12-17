import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaSettingsRequest } from "./get-settings.js";
import { buildUpdateMfaSettingsRequest } from "./update-settings.js";
import type { UpdateMfaSettingsParams } from "./update-settings.js";

export type { UpdateMfaSettingsParams } from "./update-settings.js";

export function createMfaSettingsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetMfaSettingsRequest(scopes)),
    update: async (
      params: UpdateMfaSettingsParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaSettingsRequest(params, scopes)
      ),
  };
}
