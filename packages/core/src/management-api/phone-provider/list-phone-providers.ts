import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListPhoneProvidersParams =
  Management.ListBrandingPhoneProvidersRequestParameters;
export type PhoneProvider = Management.PhoneProviderSchemaMasked;

// https://auth0.com/docs/api/management/v2/branding/get-phone-providers
//
// No pagination params exist for this endpoint (just an optional `disabled` filter) - Auth0 only
// allows one phone provider per tenant in practice (confirmed via auth0-deploy-cli's own
// PhoneProviderHandler, which warns if more), so a single call always returns everything there is.
export function buildListPhoneProvidersRequest(
  params?: ListPhoneProvidersParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:phone_providers"], scopes);
  return { method: "GET", path: "/branding/phone/providers", query: params };
}
