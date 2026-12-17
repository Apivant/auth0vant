import type { ManagementApiClient } from "../api-client.js";
import { buildGetBruteForceProtectionRequest } from "./get-brute-force-protection.js";
import { buildUpdateBruteForceProtectionRequest } from "./update-brute-force-protection.js";
import type { UpdateBruteForceProtectionParams } from "./update-brute-force-protection.js";

export { buildGetBruteForceProtectionRequest } from "./get-brute-force-protection.js";
export { buildUpdateBruteForceProtectionRequest } from "./update-brute-force-protection.js";
export type { UpdateBruteForceProtectionParams } from "./update-brute-force-protection.js";

export function createAttackProtectionBruteForceProtectionNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetBruteForceProtectionRequest(scopes)
      ),
    update: async (
      params: UpdateBruteForceProtectionParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateBruteForceProtectionRequest(params, scopes)
      ),
  };
}
