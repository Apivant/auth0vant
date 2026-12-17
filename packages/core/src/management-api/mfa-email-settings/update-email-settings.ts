import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-email-factor-settings
export type UpdateMfaEmailSettingsParams =
  Management.SetEmailFactorSettingsRequestContent;

export function buildUpdateMfaEmailSettingsRequest(
  params: UpdateMfaEmailSettingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:guardian_factors"], scopes);
  return {
    method: "PUT",
    path: "/guardian/factors/email/settings",
    body: params as unknown as Record<string, unknown>,
  };
}
