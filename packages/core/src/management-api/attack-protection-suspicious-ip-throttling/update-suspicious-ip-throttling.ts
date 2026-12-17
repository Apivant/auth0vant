import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateSuspiciousIpThrottlingParams =
  Management.UpdateSuspiciousIpThrottlingSettingsRequestContent;

// https://auth0.com/docs/api/management/v2/attack-protection/patch-suspicious-ip-throttling
export function buildUpdateSuspiciousIpThrottlingRequest(
  params: UpdateSuspiciousIpThrottlingParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/attack-protection/suspicious-ip-throttling",
    body: params as unknown as Record<string, unknown>,
  };
}
