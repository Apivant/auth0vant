import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateConnectionClientsParams =
  Management.UpdateEnabledClientConnectionsRequestContent;

// https://auth0.com/docs/api/management/v2/connections/patch-enabled-clients
//
// Diff semantics, not a full replace - each entry is `{ client_id, status }`, enabling or
// disabling just that one client. The API itself caps this at 50 entries per call ("the limit per
// PATCH request is 50 clients" - the SDK's own doc comment on
// UpdateEnabledClientConnectionsRequestContentItem.client_id); this builder mirrors the one
// endpoint call and doesn't enforce that cap itself - chunking a larger diff into multiple calls
// is the caller's job (see connectionsEntity.ts's syncEnabledClients).
export function buildUpdateConnectionClientsRequest(
  id: string,
  params: UpdateConnectionClientsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:connections"], scopes);
  return {
    method: "PATCH",
    path: `/connections/${encodeURIComponent(id)}/clients`,
    body: params,
  };
}
