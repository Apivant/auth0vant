import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateFormParams = Management.UpdateFormRequestContent;
export type Form = Management.GetFormResponseContent;

// Same reasoning as create-form.ts's own STRIPPED_CREATE_FIELDS.
const STRIPPED_UPDATE_FIELDS = [
  "id",
  "created_at",
  "updated_at",
  "embedded_at",
  "submitted_at",
] as const;

// https://auth0.com/docs/api/management/v2/forms/patch-forms-by-id
export function buildUpdateFormRequest(
  id: string,
  params: UpdateFormParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:forms"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-form"
  );

  return {
    method: "PATCH",
    path: `/forms/${encodeURIComponent(id)}`,
    body,
  };
}
