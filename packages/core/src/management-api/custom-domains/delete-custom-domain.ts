import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/custom-domains/delete-custom-domains-by-id
export function buildDeleteCustomDomainRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:custom_domains"], scopes);
  return {
    method: "DELETE",
    path: `/custom-domains/${encodeURIComponent(id)}`,
  };
}
