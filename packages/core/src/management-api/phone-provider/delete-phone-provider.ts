import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/delete-phone-providers-by-id
export function buildDeletePhoneProviderRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:phone_providers"], scopes);
  return {
    method: "DELETE",
    path: `/branding/phone/providers/${encodeURIComponent(id)}`,
  };
}
