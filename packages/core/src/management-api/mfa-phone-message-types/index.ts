import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaPhoneMessageTypesRequest } from "./get-phone-message-types.js";
import { buildUpdateMfaPhoneMessageTypesRequest } from "./update-phone-message-types.js";
import type { UpdateMfaPhoneMessageTypesParams } from "./update-phone-message-types.js";

export type { UpdateMfaPhoneMessageTypesParams } from "./update-phone-message-types.js";

export function createMfaPhoneMessageTypesNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetMfaPhoneMessageTypesRequest(scopes)
      ),
    update: async (
      params: UpdateMfaPhoneMessageTypesParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaPhoneMessageTypesRequest(params, scopes)
      ),
  };
}
