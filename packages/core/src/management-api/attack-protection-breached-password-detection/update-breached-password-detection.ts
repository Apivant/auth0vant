import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateBreachedPasswordDetectionParams =
  Management.UpdateBreachedPasswordDetectionSettingsRequestContent;

// https://auth0.com/docs/api/management/v2/attack-protection/patch-breached-password-detection
export function buildUpdateBreachedPasswordDetectionRequest(
  params: UpdateBreachedPasswordDetectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/attack-protection/breached-password-detection",
    body: params as unknown as Record<string, unknown>,
  };
}
