import type { ManagementApiClient } from "../api-client.js";
import { paginateAll } from "../pagination.js";
import { buildListTriggerBindingsRequest } from "./list-trigger-bindings.js";
import type { ListTriggerBindingsParams } from "./list-trigger-bindings.js";
import { buildUpdateTriggerBindingsRequest } from "./update-trigger-bindings.js";
import type { TriggerBindingRef } from "./update-trigger-bindings.js";
import { buildListTriggersRequest } from "./list-triggers.js";
import type { ActionTrigger, ListTriggersResponse } from "./list-triggers.js";

export { buildListTriggerBindingsRequest } from "./list-trigger-bindings.js";
export type { ListTriggerBindingsParams } from "./list-trigger-bindings.js";
export { buildUpdateTriggerBindingsRequest } from "./update-trigger-bindings.js";
export type {
  TriggerBindingRef,
  UpdateTriggerBindingsParams,
} from "./update-trigger-bindings.js";
export { buildListTriggersRequest } from "./list-triggers.js";
export type { ActionTrigger, ListTriggersResponse } from "./list-triggers.js";

// A trigger binding as the live API actually returns it - distinct from local config's own
// actions/*.json shape, since bindings aren't a pullable/pushable entity in entityRegistry.ts.
// This namespace exists purely as a helper for packages/tenant-config's own trigger-binding
// reconciliation (see reconcileTriggerBindings.ts), not as a new ENTITY_REGISTRY entry.
export interface TriggerBinding {
  id?: string;
  trigger_id?: string;
  display_name?: string;
  action?: {
    id?: string;
    name?: string;
    [key: string]: unknown;
  };
  created_at?: string;
  updated_at?: string;
}

// list() always fetches every binding, so pagination-control params aren't a meaningful caller
// input - page is managed internally by paginateAll, same convention as actions/index.ts's list.
export type ListAllTriggerBindingsParams = Omit<ListTriggerBindingsParams, "page">;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the pattern
// (including what `defaultScopes` is for) and ../requireScopes.ts for the mechanism.
export function createTriggersNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    // Always fetches every trigger the Management API currently supports - no pagination, no
    // filter params (see list-triggers.ts's own comment on why).
    listTriggers: async (scopes = defaultScopes): Promise<ActionTrigger[]> => {
      const response = await client.request<ListTriggersResponse>(
        buildListTriggersRequest(scopes)
      );
      return response.triggers ?? [];
    },
    listBindings: async (
      triggerId: string,
      params?: ListAllTriggerBindingsParams,
      scopes = defaultScopes
    ): Promise<TriggerBinding[]> =>
      paginateAll<TriggerBinding>(
        async (pageParams) => {
          const response = await client.request<{ bindings?: TriggerBinding[] }>(
            buildListTriggerBindingsRequest(
              triggerId,
              { ...params, ...pageParams },
              scopes
            )
          );
          return response.bindings ?? [];
        },
        { perPage: params?.per_page ?? undefined }
      ),
    // Replaces the *entire* bindings list for this trigger - callers must pass every binding they
    // want to keep (not just the one they're adding/changing). See TriggerBindingRef's own comment
    // for how to re-specify an existing binding unchanged.
    updateBindings: async (
      triggerId: string,
      bindings: TriggerBindingRef[],
      scopes = defaultScopes
    ): Promise<TriggerBinding[]> => {
      const response = await client.request<{ bindings?: TriggerBinding[] }>(
        buildUpdateTriggerBindingsRequest(triggerId, { bindings }, scopes)
      );
      return response.bindings ?? [];
    },
  };
}
