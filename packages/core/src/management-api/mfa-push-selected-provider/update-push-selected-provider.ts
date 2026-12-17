import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-push-notification-selected-provider
export type UpdateMfaPushSelectedProviderParams =
  Management.SetGuardianFactorsProviderPushNotificationRequestContent;

export function buildUpdateMfaPushSelectedProviderRequest(
  params: UpdateMfaPushSelectedProviderParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:guardian_factors"], scopes);
  return {
    method: "PUT",
    path: "/guardian/factors/push-notification/selected-provider",
    body: params as unknown as Record<string, unknown>,
  };
}
