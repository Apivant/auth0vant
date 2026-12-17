import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateFormParams = Management.CreateFormRequestContent;
export type Form = Management.GetFormResponseContent;

// Fields a pulled/copied form record has (Form's own shape) that CreateFormRequestContent doesn't
// accept - confirmed by diffing the two SDK types directly: only
// name/messages/languages/translations/nodes/start/ending/style are writable,
// id/created_at/updated_at/embedded_at/submitted_at are all server-assigned.
const STRIPPED_CREATE_FIELDS = [
  "id",
  "created_at",
  "updated_at",
  "embedded_at",
  "submitted_at",
] as const;

// https://auth0.com/docs/api/management/v2/forms/post-forms
export function buildCreateFormRequest(
  params: CreateFormParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:forms"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-form"
  );

  return {
    method: "POST",
    path: "/forms",
    body,
  };
}
