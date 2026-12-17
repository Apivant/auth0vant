import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListActionsParams = Management.ListActionsRequestParameters;
export type ListActionsResponse = Management.ListActionsPaginatedResponseContent;
export type Action = Management.Action;

// https://auth0.com/docs/api/management/v2/actions/get-actions
//
// Like actions-modules' list endpoint (and unlike clients'), there's no plain-array shape - every
// response is the { actions, total, page, per_page } envelope, so index.ts's list() unwraps
// .actions itself rather than handing the raw response to paginateAll.
export function buildListActionsRequest(
  params?: ListActionsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:actions"], scopes);
  return {
    method: "GET",
    path: "/actions/actions",
    query: params,
  };
}
