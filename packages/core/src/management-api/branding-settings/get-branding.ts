import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/get-branding
export function buildGetBrandingRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:branding"], scopes);
  return { method: "GET", path: "/branding" };
}
