import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateBruteForceProtectionParams =
  Management.UpdateBruteForceSettingsRequestContent;

// https://auth0.com/docs/api/management/v2/attack-protection/patch-brute-force-protection
export function buildUpdateBruteForceProtectionRequest(
  params: UpdateBruteForceProtectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/attack-protection/brute-force-protection",
    body: params as unknown as Record<string, unknown>,
  };
}
