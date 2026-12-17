import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/get-phone-providers-by-id
export function buildGetPhoneProviderRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:phone_providers"], scopes);
  return { method: "GET", path: `/branding/phone/providers/${encodeURIComponent(id)}` };
}
