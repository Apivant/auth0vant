import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-apns-provider
//
// Only accepts bundle_id/sandbox/p12 - a real p12 value should be kept out of the repo and resolved from the tenant's .env via a ##PLACEHOLDER## the same way any other secret field is (see keywordPlaceholders.ts) - nothing mfa-specific is needed for that.
export type UpdateMfaPushApnsProviderParams =
  Management.SetGuardianFactorsProviderPushNotificationApnsRequestContent;

export function buildUpdateMfaPushApnsProviderRequest(
  params: UpdateMfaPushApnsProviderParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:guardian_factors"], scopes);
  return {
    method: "PUT",
    path: "/guardian/factors/push-notification/providers/apns",
    body: params as unknown as Record<string, unknown>,
  };
}
