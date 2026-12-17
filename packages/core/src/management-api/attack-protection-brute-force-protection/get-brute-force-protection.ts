import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/attack-protection/get-brute-force-protection
export function buildGetBruteForceProtectionRequest(
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:attack_protection"], scopes);
  return { method: "GET", path: "/attack-protection/brute-force-protection" };
}
