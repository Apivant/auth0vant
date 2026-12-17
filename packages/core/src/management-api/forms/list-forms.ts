import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListFormsParams = Management.ListFormsRequestParameters;
export type FormSummary = Management.FormSummary;

// https://auth0.com/docs/api/management/v2/forms/get-forms
//
// Returns FormSummary, not the fuller Form get/create/update return - the list endpoint itself
// never includes messages/languages/translations/nodes/start/ending/style (see ../README.md).
export function buildListFormsRequest(
  params?: ListFormsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:forms"], scopes);
  return {
    method: "GET",
    path: "/forms",
    query: params,
  };
}
