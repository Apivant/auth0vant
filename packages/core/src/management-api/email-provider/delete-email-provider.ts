import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/emails/delete-provider
export function buildDeleteEmailProviderRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["delete:email_provider"], scopes);
  return { method: "DELETE", path: "/emails/provider" };
}
