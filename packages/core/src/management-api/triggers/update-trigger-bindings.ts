import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// A binding references the action it's for one of three ways. "binding_id" re-specifies a
// binding that already exists, completely unchanged, without resolving it by name or id - see
// index.ts's updateBindings for why re-specifying by binding_id matters: this endpoint replaces
// the *entire* bindings list for a trigger in one call, so preserving a binding this codebase
// doesn't track means echoing it back exactly as read, not re-deriving it from its action.
export interface TriggerBindingRef {
  ref: {
    type: "binding_id" | "action_id" | "action_name";
    value: string;
  };
  display_name?: string;
}

export interface UpdateTriggerBindingsParams {
  bindings: TriggerBindingRef[];
}

// https://auth0.com/docs/api/management/v2/actions/put-bindings
//
// Despite "put" in the docs page name, the actual method is PATCH - confirmed against the `auth0`
// npm package's own generated client (node_modules/auth0/dist/cjs/management/api/resources/
// actions/resources/triggers/resources/bindings/client/Client.js), not guessed from the docs URL.
export function buildUpdateTriggerBindingsRequest(
  triggerId: string,
  params: UpdateTriggerBindingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:actions"], scopes);
  return {
    method: "PATCH",
    path: `/actions/triggers/${encodeURIComponent(triggerId)}/bindings`,
    body: params,
  };
}
