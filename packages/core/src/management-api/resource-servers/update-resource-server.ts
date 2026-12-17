import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { debugLog } from "../../logger.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateResourceServerParams = Management.UpdateResourceServerRequestContent;
export type ResourceServer = Management.ResourceServer;

// The two named built-in APIs every tenant has - confirmed against auth0-deploy-cli's own
// ResourceServersHandler (updateResourceServer), which special-cases these two names rather than
// is_system generally.
const MANAGEMENT_API_NAME = "Auth0 Management API";
const MY_ACCOUNT_API_NAME = "Auth0 My Account API";

// Fields a pulled/copied resource server record has that UpdateResourceServerRequestContent
// doesn't accept at all, regardless of is_system - confirmed by diffing the two SDK types
// directly: id/is_system are server-assigned, identifier is immutable once set, client_id is
// read-only, and token_lifetime_for_web is response-only on this endpoint (can't be written back
// through create or update).
const STRIPPED_UPDATE_FIELDS = [
  "id",
  "is_system",
  "identifier",
  "client_id",
  "token_lifetime_for_web",
] as const;

// The Management API and My Account API resource servers only accept a small allowlist of fields
// on update - name can't change for either, and most of what a GET returns for them (scopes,
// signing config, token dialect, ...) is fixed by Auth0 itself. Started from auth0-deploy-cli's
// own ResourceServersHandler.updateResourceServer, then corrected twice against a real tenant -
// deploy-cli's own list turned out to include three fields the live API actually rejects for the
// Management API specifically:
// - `subject_type_authorization` - 400 "Field subject_type_authorization.client cannot be
//   updated for identifier ..." - that field's `client` policy is fixed to
//   `require_client_grant` for the Management API specifically (how M2M access to it always
//   works).
// - `proof_of_possession` - 400 "proof_of_possession is not allowed for this resource server."
// - `authorization_policy` - 400 "Additional properties not allowed: authorization_policy" (a
//   schema-level rejection, not even a semantic one - the Management API's own PATCH schema
//   doesn't recognize this field at all).
// All three were tested directly (`AUTH0_LOG=debug npm run push`, then reverted), not assumed -
// `token_lifetime`/`skip_consent_for_verifiable_first_party_clients` are the only two fields
// confirmed to actually succeed. Don't re-add any of the three above without testing again -
// deploy-cli's own list isn't a reliable source for what this specific API version accepts.
const NAMED_SYSTEM_API_EDITABLE_FIELDS = new Set<string>([
  "token_lifetime",
  "skip_consent_for_verifiable_first_party_clients",
]);

function restrictToNamedSystemApiFields(
  body: Record<string, unknown>,
  name: string
): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  const dropped: string[] = [];

  for (const [key, value] of Object.entries(body)) {
    if (NAMED_SYSTEM_API_EDITABLE_FIELDS.has(key)) {
      kept[key] = value;
    } else {
      dropped.push(key);
    }
  }

  debugLog(
    `[update-resource-server] restricting update to its named-system-API allowlist for "${name}"` +
      `${dropped.length > 0 ? ` - dropping [${dropped.join(", ")}]` : ""}`
  );

  return kept;
}

// https://auth0.com/docs/api/management/v2/resource-servers/patch-resource-servers-by-id
//
// `is_system` on the local record (not sent to the API - it's stripped below like every other
// read-only field) decides which restriction applies:
// - "Auth0 Management API"/"Auth0 My Account API" by name: restricted to
//   NAMED_SYSTEM_API_EDITABLE_FIELDS - every other field the API would reject outright.
// - Any other is_system record: only `name` is additionally dropped (the one field every
//   is_system record can't rename), since Auth0 may ship other built-in APIs this project hasn't
//   seen yet and there's no full allowlist to port for those.
export function buildUpdateResourceServerRequest(
  id: string,
  params: UpdateResourceServerParams & { is_system?: boolean },
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:resource_servers"], scopes);

  const { is_system, ...rest } = params as Record<string, unknown> & {
    is_system?: boolean;
  };
  let body = stripFields(rest, STRIPPED_UPDATE_FIELDS, "update-resource-server");

  if (is_system === true) {
    body =
      rest.name === MANAGEMENT_API_NAME || rest.name === MY_ACCOUNT_API_NAME
        ? restrictToNamedSystemApiFields(body, String(rest.name))
        : stripFields(body, ["name"], "update-resource-server");
  }

  return {
    method: "PATCH",
    path: `/resource-servers/${encodeURIComponent(id)}`,
    body,
  };
}
