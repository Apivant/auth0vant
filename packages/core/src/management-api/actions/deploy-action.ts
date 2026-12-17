import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/actions/post-deploy-action
//
// Deploying an action creates a new immutable version and, if the action is already bound to a
// trigger, takes effect immediately. There's no body - whatever the current draft is becomes the
// new version. See create-action.ts's `deploy` flag for the create-time equivalent, and
// publish-action-module-version.ts for the same split on actions-modules.
//
// Scope requirement is inferred, not verified against a live call - Auth0's RBAC has no
// deploy-specific scope, only the shared actions one.
export function buildDeployActionRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:actions"], scopes);
  return {
    method: "POST",
    path: `/actions/actions/${encodeURIComponent(id)}/deploy`,
  };
}
