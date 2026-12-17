import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/tenants/get-settings
export function buildGetSettingsRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:tenant_settings"], scopes);
  return { method: "GET", path: "/tenants/settings" };
}
