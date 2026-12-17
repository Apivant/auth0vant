import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateClientGrantParams = Management.UpdateClientGrantRequestContent;
export type ClientGrant = Management.ClientGrantResponseContent;

// Fields a pulled/copied client grant record has that UpdateClientGrantRequestContent doesn't
// accept at all - confirmed by diffing the two SDK types directly: id/is_system are
// server-assigned, and audience/client_id/default_for/subject_type are all immutable once set
// (none of the four appear anywhere in UpdateClientGrantRequestContent). Stripped unconditionally,
// not just when a local file's value differs from what's live - sending any of these in a PATCH
// body gets "Additional properties not allowed" regardless of whether the value actually changed,
// same as every other entity's own write-path strip.
//
// This project deliberately doesn't try to detect or reconcile a changed immutable field (no
// delete+recreate, no client-side mismatch check, unlike auth0-deploy-cli's own subject_type
// handling) - an attempted change to one of these is simply dropped here; the local file still
// shows the old value until the next pull overwrites it with what's actually live.
const STRIPPED_UPDATE_FIELDS = [
  "id",
  "client_id",
  "audience",
  "default_for",
  "is_system",
  "subject_type",
] as const;

// https://auth0.com/docs/api/management/v2/client-grants/patch-client-grants-by-id
//
// `is_system` blocks the whole update, not just a restricted field set - per the SDK's own doc
// comment on ClientGrantResponseContent.is_system, a system grant "cannot be modified ...
// directly," full stop. Different from resource-servers' own is_system handling (which still
// allows a narrow, named-API-specific update) - there's no partial-update case for a system grant
// to carve out, so this refuses up front rather than guessing at one.
export function buildUpdateClientGrantRequest(
  id: string,
  params: UpdateClientGrantParams & { is_system?: boolean },
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:client_grants"], scopes);

  if ((params as unknown as Record<string, unknown>).is_system === true) {
    throw new Error(
      'A client grant marked "is_system" is created by Auth0 itself - it can\'t be modified ' +
        "through this endpoint."
    );
  }

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-client-grant"
  );

  return {
    method: "PATCH",
    path: `/client-grants/${encodeURIComponent(id)}`,
    body,
  };
}
