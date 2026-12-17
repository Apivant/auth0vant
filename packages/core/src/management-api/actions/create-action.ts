import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields, stripSecretsUpdatedAt } from "../stripFields.js";

export type CreateActionParams = Management.CreateActionRequestContent;

const STRIPPED_CREATE_FIELDS = [
  "id",
  "all_changes_deployed",
  "deployed_version",
  "installed_integration_id",
  "integration",
  "status",
  "built_at",
  "created_at",
  "updated_at",
] as const;

// https://auth0.com/docs/api/management/v2/actions/post-action
//
// `deploy` isn't stripped - the API supports deploying an action's first version immediately on
// create (like actions-modules' `publish`), so a brand-new action doesn't need a separate
// deploy-action.ts call right after. Whether a caller sets it is a push-orchestration decision,
// not this layer's - see packages/core/src/management-api/AGENTS.md.
export function buildCreateActionRequest(
  params: CreateActionParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:actions"], scopes);

  // Unlike Management.Client, this SDK type has no catch-all index signature, so a direct cast
  // to Record<string, unknown> isn't comparable enough for TS - go through unknown first.
  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-action"
  );
  if ("secrets" in body) {
    body.secrets = stripSecretsUpdatedAt(body.secrets, "create-action");
  }

  return {
    method: "POST",
    path: "/actions/actions",
    body,
  };
}
