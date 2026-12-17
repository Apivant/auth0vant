import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";
import { removeUnwritableTenantFlags } from "./flags.js";

export type UpdateSettingsParams = Management.UpdateTenantSettingsRequestContent;

// Read-only - the GET response's own list of what sandbox_version may be set to, not itself
// settable. Confirmed by diffing the SDK's GetTenantSettingsResponseContent against
// UpdateTenantSettingsRequestContent field by field - this is the *only* field present on one but
// not the other (see ../AGENTS.md's "verify against actual current source" - this wasn't assumed).
const STRIPPED_UPDATE_FIELDS = ["sandbox_versions_available"] as const;

// https://auth0.com/docs/api/management/v2/tenants/patch-settings
//
// Every other field a pulled settings record has round-trips as-is on write - including
// session_lifetime_in_minutes/idle_session_lifetime_in_minutes/ephemeral_session_lifetime_in_minutes/
// idle_ephemeral_session_lifetime_in_minutes, which this entity stores at rest in minutes (see
// lifetimes.ts for why) and which PATCH accepts directly, confirmed on
// UpdateTenantSettingsRequestContent itself - no conversion needed here.
export function buildUpdateSettingsRequest(
  params: UpdateSettingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:tenant_settings"], scopes);
  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-settings"
  );
  if (body.flags && typeof body.flags === "object") {
    body.flags = removeUnwritableTenantFlags(
      body.flags as Record<string, unknown>,
      "update-settings"
    );
  }
  return { method: "PATCH", path: "/tenants/settings", body };
}
