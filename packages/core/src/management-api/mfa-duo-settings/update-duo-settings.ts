import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-duo-factor-settings
//
// skey (Duo's secret key) should be kept out of the repo and resolved from the tenant's .env via a ##PLACEHOLDER## the same way any other secret field is (see keywordPlaceholders.ts) - nothing mfa-specific is needed for that.
export type UpdateMfaDuoSettingsParams =
  Management.SetGuardianFactorDuoSettingsRequestContent;

export function buildUpdateMfaDuoSettingsRequest(
  params: UpdateMfaDuoSettingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:guardian_factors"], scopes);
  return {
    method: "PUT",
    path: "/guardian/factors/duo/settings",
    body: params as unknown as Record<string, unknown>,
  };
}
