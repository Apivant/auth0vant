import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/get-universal-login
export function buildGetUniversalLoginTemplateRequest(
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:branding"], scopes);
  return { method: "GET", path: "/branding/templates/universal-login" };
}
