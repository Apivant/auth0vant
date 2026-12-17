import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/emails/get-provider
//
// A bare GET only returns "name"/"enabled" by default - "credentials"/"default_from_address"/
// "settings" need an explicit fields/include_fields request or they're silently left off the
// response (confirmed by the SDK's own GetEmailProviderRequestParameters doc comment: "Leave
// empty to retrieve name and enabled. Additional fields available include credentials,
// default_from_address, and settings."). Always requesting every field here means a caller never
// needs to know to ask - same "mechanical, not fixable by editing local config" reasoning as any
// other builder-level field handling.
export function buildGetEmailProviderRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:email_provider"], scopes);
  return {
    method: "GET",
    path: "/emails/provider",
    query: {
      fields: "name,enabled,default_from_address,credentials,settings",
      include_fields: true,
    },
  };
}
