import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/get-guardian-settings
//
// Tenant-wide MFA session behavior (remember-me, inactivity/overall timeouts) - a tenant setting in its own right, not factor- or policy-specific, hence the read:tenant_settings scope rather than a guardian one.
export function buildGetMfaSettingsRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:tenant_settings"], scopes);
  return { method: "GET", path: "/guardian/settings" };
}
