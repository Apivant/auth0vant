import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ActionTrigger = Management.ActionTrigger;
export type ListTriggersResponse = Management.ListActionTriggersResponseContent;

// https://auth0.com/docs/api/management/v2/actions/get-triggers
//
// Unlike list-trigger-bindings.ts, this takes no triggerId/pagination params - the SDK's own
// generated client (node_modules/auth0/dist/cjs/management/api/resources/actions/resources/
// triggers/client/Client.js) confirms this is a single unpaginated call returning every trigger
// the Management API currently supports.
export function buildListTriggersRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:actions"], scopes);
  return {
    method: "GET",
    path: "/actions/triggers",
  };
}
