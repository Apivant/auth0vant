import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields, stripSecretsUpdatedAt } from "../stripFields.js";

export type UpdateActionModuleParams = Management.UpdateActionModuleRequestContent;

const STRIPPED_UPDATE_FIELDS = [
  "id",
  "name", // not accepted by this call - a module can't be renamed after creation
  "actions_using_module_total",
  "all_changes_published",
  "latest_version_number",
  "latest_version",
  "created_at",
  "updated_at",
] as const;

// https://auth0.com/docs/api/management/v2/actions/patch-action-module
//
// Only { code, secrets, dependencies } are ever accepted here - everything else on this list is
// read-only, or (name) immutable, and would otherwise come along for free from a previously
// pulled local file being reused as the write body.
export function buildUpdateActionModuleRequest(
  id: string,
  params: UpdateActionModuleParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:actions"], scopes);

  // Unlike Management.Client, this SDK type has no catch-all index signature, so a direct cast
  // to Record<string, unknown> isn't comparable enough for TS - go through unknown first.
  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-action-module"
  );
  if ("secrets" in body) {
    body.secrets = stripSecretsUpdatedAt(body.secrets, "update-action-module");
  }

  return {
    method: "PATCH",
    path: `/actions/modules/${encodeURIComponent(id)}`,
    body,
  };
}
