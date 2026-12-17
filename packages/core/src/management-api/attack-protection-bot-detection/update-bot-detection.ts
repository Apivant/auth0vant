import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateBotDetectionParams =
  Management.UpdateBotDetectionSettingsRequestContent;

// https://auth0.com/docs/api/management/v2/attack-protection/patch-bot-detection
export function buildUpdateBotDetectionRequest(
  params: UpdateBotDetectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/attack-protection/bot-detection",
    body: params as unknown as Record<string, unknown>,
  };
}
