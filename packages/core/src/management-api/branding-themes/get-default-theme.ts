import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/get-branding-theme-default
export function buildGetDefaultThemeRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:branding"], scopes);
  return { method: "GET", path: "/branding/themes/default" };
}
