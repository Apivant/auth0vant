import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaEmailSettingsRequest } from "./get-email-settings.js";
import { buildUpdateMfaEmailSettingsRequest } from "./update-email-settings.js";
import type { UpdateMfaEmailSettingsParams } from "./update-email-settings.js";

export type { UpdateMfaEmailSettingsParams } from "./update-email-settings.js";

export function createMfaEmailSettingsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetMfaEmailSettingsRequest(scopes)),
    update: async (
      params: UpdateMfaEmailSettingsParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaEmailSettingsRequest(params, scopes)
      ),
  };
}
