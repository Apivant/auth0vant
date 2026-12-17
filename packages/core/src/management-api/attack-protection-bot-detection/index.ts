import type { ManagementApiClient } from "../api-client.js";
import { buildGetBotDetectionRequest } from "./get-bot-detection.js";
import { buildUpdateBotDetectionRequest } from "./update-bot-detection.js";
import type { UpdateBotDetectionParams } from "./update-bot-detection.js";

export { buildGetBotDetectionRequest } from "./get-bot-detection.js";
export { buildUpdateBotDetectionRequest } from "./update-bot-detection.js";
export type { UpdateBotDetectionParams } from "./update-bot-detection.js";

export function createAttackProtectionBotDetectionNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetBotDetectionRequest(scopes)),
    update: async (
      params: UpdateBotDetectionParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateBotDetectionRequest(params, scopes)
      ),
  };
}
