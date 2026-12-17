import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type GetFormParams = Management.GetFormRequestParameters;
export type Form = Management.GetFormResponseContent;

// https://auth0.com/docs/api/management/v2/forms/get-forms-by-id
export function buildGetFormRequest(
  id: string,
  params?: GetFormParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:forms"], scopes);
  return {
    method: "GET",
    path: `/forms/${encodeURIComponent(id)}`,
    query: params,
  };
}
