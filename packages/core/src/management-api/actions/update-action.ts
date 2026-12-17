import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields, stripSecretsUpdatedAt } from "../stripFields.js";

export type UpdateActionParams = Management.UpdateActionRequestContent;

const STRIPPED_UPDATE_FIELDS = [
  "id",
  "all_changes_deployed",
  "deployed_version",
  "installed_integration_id",
  "integration",
  "status",
  "built_at",
  "created_at",
  "updated_at",
  "deploy", // only a create-time flag - not part of UpdateActionRequestContent
] as const;

// https://auth0.com/docs/api/management/v2/actions/patch-action
//
// Updating an already-bound action does NOT take effect until it's deployed - this call only
// changes the draft (see deploy-action.ts).
export function buildUpdateActionRequest(
  id: string,
  params: UpdateActionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:actions"], scopes);

  // Unlike Management.Client, this SDK type has no catch-all index signature, so a direct cast
  // to Record<string, unknown> isn't comparable enough for TS - go through unknown first.
  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-action"
  );
  if ("secrets" in body) {
    body.secrets = stripSecretsUpdatedAt(body.secrets, "update-action");
  }

  return {
    method: "PATCH",
    path: `/actions/actions/${encodeURIComponent(id)}`,
    body,
  };
}
