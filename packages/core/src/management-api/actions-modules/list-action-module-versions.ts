import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListActionModuleVersionsParams =
  Management.GetActionModuleVersionsRequestParameters;
export type ListActionModuleVersionsResponse =
  Management.GetActionModuleVersionsResponseContent;
export type ActionModuleVersion = Management.ActionModuleVersion;

// https://auth0.com/docs/api/management/v2/actions/get-action-module-versions
//
// Same envelope shape as list-action-modules.ts - { versions, total, page, per_page }, not a
// plain array - so index.ts's listVersions() unwraps .versions itself.
export function buildListActionModuleVersionsRequest(
  id: string,
  params?: ListActionModuleVersionsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:actions"], scopes);
  return {
    method: "GET",
    path: `/actions/modules/${encodeURIComponent(id)}/versions`,
    query: params,
  };
}
