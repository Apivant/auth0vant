import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateConnectionParams = Management.UpdateConnectionRequestContent;
export type Connection = Management.GetConnectionResponseContent;

// Fields a pulled/copied connection record has that UpdateConnectionRequestContent doesn't
// accept at all - confirmed by diffing the two SDK types directly: id is server-assigned, and
// name/strategy are both immutable once a connection is created (UpdateConnectionRequestContent
// has no properties for either - a PATCH body that includes them would be rejected).
// enabled_clients is also stripped here, even though the type technically accepts it - see
// create-connection.ts's own comment for why.
const STRIPPED_UPDATE_FIELDS = ["id", "name", "strategy", "enabled_clients"] as const;

// https://auth0.com/docs/api/management/v2/connections/patch-connections-by-id
//
// enabled_clients is stripped rather than sent - see create-connection.ts's own comment for why.
export function buildUpdateConnectionRequest(
  id: string,
  params: UpdateConnectionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:connections"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-connection"
  );

  return {
    method: "PATCH",
    path: `/connections/${encodeURIComponent(id)}`,
    body,
  };
}
