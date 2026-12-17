import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export interface ListTriggerBindingsParams {
  page?: number;
  per_page?: number;
}

// https://auth0.com/docs/api/management/v2/actions/get-bindings
export function buildListTriggerBindingsRequest(
  triggerId: string,
  params?: ListTriggerBindingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:actions"], scopes);
  return {
    method: "GET",
    path: `/actions/triggers/${encodeURIComponent(triggerId)}/bindings`,
    query: params,
  };
}
