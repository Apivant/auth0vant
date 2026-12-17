import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateConnectionParams = Management.CreateConnectionRequestContent;
export type Connection = Management.GetConnectionResponseContent;

// Fields a pulled/copied connection record has (GetConnectionResponseContent's own shape) that
// CreateConnectionRequestContent doesn't accept - confirmed by diffing the two SDK types
// directly: id is server-assigned. enabled_clients is also stripped here, even though the type
// technically accepts it - see this function's own comment below for why.
const STRIPPED_CREATE_FIELDS = ["id", "enabled_clients"] as const;

// https://auth0.com/docs/api/management/v2/connections/post-connections
//
// enabled_clients is stripped rather than sent: the SDK's own doc comment on it says "NOT
// RECOMMENDED - use PATCH /connections/{id}/clients instead", and confirmed against a real
// tenant that the plain field doesn't reliably come back on a GET either (see get-connection.ts's
// own comment and connectionsEntity.ts, which reads/writes this exclusively through that
// dedicated endpoint instead). Confirmed with the user 2026-12-17 to stop relying on the
// deprecated field entirely, not just supplement it - a connection's enabled clients are synced
// after create/update via entityRegistry.ts's own publishAfterWrite hook, not through this call.
export function buildCreateConnectionRequest(
  params: CreateConnectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:connections"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-connection"
  );

  return {
    method: "POST",
    path: "/connections",
    body,
  };
}
