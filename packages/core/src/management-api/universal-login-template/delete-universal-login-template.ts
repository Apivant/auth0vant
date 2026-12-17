import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/delete-universal-login
export function buildDeleteUniversalLoginTemplateRequest(
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:branding"], scopes);
  return { method: "DELETE", path: "/branding/templates/universal-login" };
}
