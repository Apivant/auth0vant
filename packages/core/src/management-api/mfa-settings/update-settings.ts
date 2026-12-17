import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-guardian-settings
export type UpdateMfaSettingsParams = Management.SetGuardianSettingsRequestContent;

export function buildUpdateMfaSettingsRequest(
  params: UpdateMfaSettingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:tenant_settings"], scopes);
  return {
    method: "PUT",
    path: "/guardian/settings",
    body: params as unknown as Record<string, unknown>,
  };
}
