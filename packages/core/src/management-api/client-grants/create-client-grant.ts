import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateClientGrantParams = Management.CreateClientGrantRequestContent;
export type ClientGrant = Management.ClientGrantResponseContent;

// Fields a pulled/copied client grant record has (ClientGrantResponseContent's own shape) that
// CreateClientGrantRequestContent doesn't accept - confirmed by diffing the two SDK types
// directly: both are server-assigned.
const STRIPPED_CREATE_FIELDS = ["id", "is_system"] as const;

// https://auth0.com/docs/api/management/v2/client-grants/post-client-grants
//
// No client_id/default_for mutual-exclusivity check, no allow_all_scopes-vs-scope check - both
// are shapes the API itself already rejects with a clear 400, and this project prints that
// cleanly (see packages/core/src/ui.ts's printCliError) rather than duplicating the check here.
//
// `is_system` is different - it's not a shape the API happens to reject, it's a record that can
// never legitimately be created through this endpoint at all. Per the SDK's own doc comment on
// ClientGrantResponseContent.is_system: "this grant is a special grant created by Auth0. It
// cannot be modified or deleted directly" - ported here the same way resource-servers' own
// is_system guard was (create-resource-server.ts), refused up front rather than attempting a
// guaranteed-failing call.
export function buildCreateClientGrantRequest(
  params: CreateClientGrantParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:client_grants"], scopes);

  if ((params as unknown as Record<string, unknown>).is_system === true) {
    throw new Error(
      'A client grant marked "is_system" is created by Auth0 itself - it can\'t be created ' +
        "through this endpoint."
    );
  }

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-client-grant"
  );

  return {
    method: "POST",
    path: "/client-grants",
    body,
  };
}
