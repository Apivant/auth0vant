import type { ManagementApiClient } from "../api-client.js";
import { buildGetSuspiciousIpThrottlingRequest } from "./get-suspicious-ip-throttling.js";
import { buildUpdateSuspiciousIpThrottlingRequest } from "./update-suspicious-ip-throttling.js";
import type { UpdateSuspiciousIpThrottlingParams } from "./update-suspicious-ip-throttling.js";

export { buildGetSuspiciousIpThrottlingRequest } from "./get-suspicious-ip-throttling.js";
export { buildUpdateSuspiciousIpThrottlingRequest } from "./update-suspicious-ip-throttling.js";
export type { UpdateSuspiciousIpThrottlingParams } from "./update-suspicious-ip-throttling.js";

export function createAttackProtectionSuspiciousIpThrottlingNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetSuspiciousIpThrottlingRequest(scopes)
      ),
    update: async (
      params: UpdateSuspiciousIpThrottlingParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateSuspiciousIpThrottlingRequest(params, scopes)
      ),
  };
}
