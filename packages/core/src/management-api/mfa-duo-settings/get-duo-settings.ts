import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/get-duo-factor-settings
//
// Duo's secret key is never echoed back by this GET - only integration key/hostname. The "/settings"
// suffix matches email/phone factor settings' own path shape - inferred from the SDK's own nested
// factors.duo.settings client (not independently doc-confirmed like those two), so worth confirming
// against a real Duo-configured tenant if one's available.
export function buildGetMfaDuoSettingsRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:guardian_factors"], scopes);
  return { method: "GET", path: "/guardian/factors/duo/settings" };
}
