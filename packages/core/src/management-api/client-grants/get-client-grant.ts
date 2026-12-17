import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ClientGrant = Management.ClientGrantResponseContent;

// https://auth0.com/docs/api/management/v2/client-grants/get-client-grants-by-id
//
// No query parameters - the SDK's own request types have none for this one endpoint.
export function buildGetClientGrantRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:client_grants"], scopes);
  return {
    method: "GET",
    path: `/client-grants/${encodeURIComponent(id)}`,
  };
}
