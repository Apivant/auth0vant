import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields, stripSecretsUpdatedAt } from "../stripFields.js";

export type CreateActionModuleParams = Management.CreateActionModuleRequestContent;

const STRIPPED_CREATE_FIELDS = [
  "id",
  "actions_using_module_total",
  "all_changes_published",
  "latest_version_number",
  "latest_version",
  "created_at",
  "updated_at",
] as const;

// https://auth0.com/docs/api/management/v2/actions/post-action-module
//
// `publish` isn't stripped - the API itself supports publishing a module's first version at
// create time (unlike update, which has no such flag - see publish-action-module-version.ts for
// the only way to publish after that). Whether a caller sets it is a push-orchestration decision,
// not this layer's - see packages/core/src/management-api/AGENTS.md on where that boundary sits.
export function buildCreateActionModuleRequest(
  params: CreateActionModuleParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:actions"], scopes);

  // Unlike Management.Client, this SDK type has no catch-all index signature, so a direct cast
  // to Record<string, unknown> isn't comparable enough for TS - go through unknown first.
  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-action-module"
  );
  if ("secrets" in body) {
    body.secrets = stripSecretsUpdatedAt(body.secrets, "create-action-module");
  }

  return {
    method: "POST",
    path: "/actions/modules",
    body,
  };
}
