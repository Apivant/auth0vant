import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListActionModulesParams = Management.GetActionModulesRequestParameters;
export type ListActionModulesResponse = Management.GetActionModulesResponseContent;
export type ActionModule = Management.ActionModuleListItem;

// https://auth0.com/docs/api/management/v2/actions/get-action-modules
//
// Unlike clients' list endpoint, this one has no plain-array shape - every response is the
// { modules, total, page, per_page } envelope, so index.ts's list() unwraps .modules itself
// rather than handing the raw response to paginateAll.
export function buildListActionModulesRequest(
  params?: ListActionModulesParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:actions"], scopes);
  return {
    method: "GET",
    path: "/actions/modules",
    query: params,
  };
}
