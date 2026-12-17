import type { ManagementApiClient } from "../api-client.js";
import { buildGetBreachedPasswordDetectionRequest } from "./get-breached-password-detection.js";
import { buildUpdateBreachedPasswordDetectionRequest } from "./update-breached-password-detection.js";
import type { UpdateBreachedPasswordDetectionParams } from "./update-breached-password-detection.js";

export { buildGetBreachedPasswordDetectionRequest } from "./get-breached-password-detection.js";
export { buildUpdateBreachedPasswordDetectionRequest } from "./update-breached-password-detection.js";
export type { UpdateBreachedPasswordDetectionParams } from "./update-breached-password-detection.js";

export function createAttackProtectionBreachedPasswordDetectionNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetBreachedPasswordDetectionRequest(scopes)
      ),
    update: async (
      params: UpdateBreachedPasswordDetectionParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateBreachedPasswordDetectionRequest(params, scopes)
      ),
  };
}
