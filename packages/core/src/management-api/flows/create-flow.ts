import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateFlowParams = Management.CreateFlowRequestContent;
export type Flow = Management.GetFlowResponseContent;

// Fields a pulled/copied flow record has (Flow's own shape) that CreateFlowRequestContent doesn't
// accept - confirmed by diffing the two SDK types directly: only `name`/`actions` are writable,
// id/created_at/updated_at/executed_at are all server-assigned.
const STRIPPED_CREATE_FIELDS = ["id", "created_at", "updated_at", "executed_at"] as const;

// https://auth0.com/docs/api/management/v2/flows/post-flows
export function buildCreateFlowRequest(
  params: CreateFlowParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:flows"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-flow"
  );

  return {
    method: "POST",
    path: "/flows",
    body,
  };
}
