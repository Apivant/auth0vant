import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaDuoSettingsRequest } from "./get-duo-settings.js";
import { buildUpdateMfaDuoSettingsRequest } from "./update-duo-settings.js";
import type { UpdateMfaDuoSettingsParams } from "./update-duo-settings.js";

export type { UpdateMfaDuoSettingsParams } from "./update-duo-settings.js";

export function createMfaDuoSettingsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetMfaDuoSettingsRequest(scopes)),
    update: async (
      params: UpdateMfaDuoSettingsParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaDuoSettingsRequest(params, scopes)
      ),
  };
}
