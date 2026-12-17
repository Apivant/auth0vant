import type { ManagementApiClient } from "../api-client.js";
import { buildGetPhoneProviderProtectionRequest } from "./get-phone-provider-protection.js";
import { buildUpdatePhoneProviderProtectionRequest } from "./update-phone-provider-protection.js";
import type { UpdatePhoneProviderProtectionParams } from "./update-phone-provider-protection.js";

export { buildGetPhoneProviderProtectionRequest } from "./get-phone-provider-protection.js";
export { buildUpdatePhoneProviderProtectionRequest } from "./update-phone-provider-protection.js";
export type { UpdatePhoneProviderProtectionParams } from "./update-phone-provider-protection.js";

export function createAttackProtectionPhoneProviderProtectionNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetPhoneProviderProtectionRequest(scopes)
      ),
    update: async (
      params: UpdatePhoneProviderProtectionParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdatePhoneProviderProtectionRequest(params, scopes)
      ),
  };
}
