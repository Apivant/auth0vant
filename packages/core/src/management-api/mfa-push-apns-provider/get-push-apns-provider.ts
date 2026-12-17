import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/get-apns-provider
//
// The APNs certificate/key itself is never echoed back by this GET - only metadata (bundle id, sandbox flag, etc). FCM and FCMv1 have no equivalent GET at all (the SDK only exposes set/update for them) - excluded here until the write side makes that moot.
export function buildGetMfaPushApnsProviderRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:guardian_factors"], scopes);
  return { method: "GET", path: "/guardian/factors/push-notification/providers/apns" };
}
