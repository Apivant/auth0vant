import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateFlowParams = Management.UpdateFlowRequestContent;
export type Flow = Management.GetFlowResponseContent;

// Same reasoning as create-flow.ts's own STRIPPED_CREATE_FIELDS - UpdateFlowRequestContent only
// accepts `name`/`actions` too.
const STRIPPED_UPDATE_FIELDS = ["id", "created_at", "updated_at", "executed_at"] as const;

// https://auth0.com/docs/api/management/v2/flows/patch-flows-by-id
export function buildUpdateFlowRequest(
  id: string,
  params: UpdateFlowParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:flows"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-flow"
  );

  return {
    method: "PATCH",
    path: `/flows/${encodeURIComponent(id)}`,
    body,
  };
}
