import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/custom-domains/get-custom-domains-by-id
export function buildGetCustomDomainRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:custom_domains"], scopes);
  return {
    method: "GET",
    path: `/custom-domains/${encodeURIComponent(id)}`,
  };
}
