import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/get-factors
//
// Enable/disable status per factor (sms, push-notification, otp, email, duo, webauthn-roaming, webauthn-platform, recovery-code, passkey) - no create/delete, this is the full fixed set every tenant has.
export function buildGetMfaFactorsRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:guardian_factors"], scopes);
  return { method: "GET", path: "/guardian/factors" };
}
