import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdatePhoneProviderProtectionParams =
  Management.PatchPhoneProviderProtectionRequestContent;

// https://auth0.com/docs/api/management/v2/attack-protection/patch-phone-provider-protection
export function buildUpdatePhoneProviderProtectionRequest(
  params: UpdatePhoneProviderProtectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/attack-protection/phone-provider-protection",
    body: params as unknown as Record<string, unknown>,
  };
}
