import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/actions/post-action-module-version
//
// No entity in this repo so far has a separate "publish" step from create/update - a module's
// (and an action's - see the future actions/ entity) draft and its published version are genuinely
// different resources. This call publishes the module's *current draft* as a new immutable
// version; the module record itself (code/dependencies/secrets) is unaffected, only its
// `all_changes_published`/`latest_version_number` move. Whether/when to call this (e.g. "every
// push" vs. only when all_changes_published is false) is a push-orchestration decision - see
// packages/core/src/management-api/AGENTS.md on where that boundary sits, and
// README.md in this directory for the still-open question of reconciling the new version number
// back onto any action that references this module.
//
// Scope requirement is inferred, not verified against a live call - Auth0's RBAC has no
// module-specific scope family, only the shared actions one, so this assumes publishing a version
// needs the same write scope as any other actions-resource mutation.
export function buildPublishActionModuleVersionRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:actions"], scopes);
  return {
    method: "POST",
    path: `/actions/modules/${encodeURIComponent(id)}/versions`,
  };
}
