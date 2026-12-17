import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListCustomDomainsParams = Management.ListCustomDomainsRequestParameters;
export type CustomDomain = Management.CustomDomain;

// https://auth0.com/docs/api/management/v2/custom-domains/get-custom-domains
//
// Unlike clients/actions, the response is a plain array with no pagination envelope - the API
// itself has no page/per_page params for this endpoint.
export function buildListCustomDomainsRequest(
  params?: ListCustomDomainsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:custom_domains"], scopes);
  return {
    method: "GET",
    path: "/custom-domains",
    query: params,
  };
}
