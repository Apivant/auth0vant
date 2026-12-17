import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type GetConnectionClientsParams =
  Management.GetConnectionEnabledClientsRequestParameters;
export type ConnectionEnabledClient = Management.ConnectionEnabledClient;

// https://auth0.com/docs/api/management/v2/connections/get-enabled-clients
//
// The real, non-deprecated way to read which clients a connection is enabled for - the plain
// `enabled_clients` field on GetConnectionResponseContent is documented "DEPRECATED ... use
// GET /connections/:id/clients instead" (see create-connection.ts's own comment on why this
// module stops relying on that field at all, for both reads and writes).
export function buildGetConnectionClientsRequest(
  id: string,
  params?: GetConnectionClientsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:connections"], scopes);
  return {
    method: "GET",
    path: `/connections/${encodeURIComponent(id)}/clients`,
    query: params,
  };
}
