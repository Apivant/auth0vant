import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-phone-factor-settings
export type UpdateMfaPhoneSettingsParams =
  Management.SetPhoneFactorSettingsRequestContent;

export function buildUpdateMfaPhoneSettingsRequest(
  params: UpdateMfaPhoneSettingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:guardian_factors"], scopes);
  return {
    method: "PUT",
    path: "/guardian/factors/phone/settings",
    body: params as unknown as Record<string, unknown>,
  };
}
