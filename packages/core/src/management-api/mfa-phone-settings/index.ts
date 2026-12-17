import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaPhoneSettingsRequest } from "./get-phone-settings.js";
import { buildUpdateMfaPhoneSettingsRequest } from "./update-phone-settings.js";
import type { UpdateMfaPhoneSettingsParams } from "./update-phone-settings.js";

export type { UpdateMfaPhoneSettingsParams } from "./update-phone-settings.js";

export function createMfaPhoneSettingsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetMfaPhoneSettingsRequest(scopes)),
    update: async (
      params: UpdateMfaPhoneSettingsParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaPhoneSettingsRequest(params, scopes)
      ),
  };
}
