import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdatePhoneProviderParams =
  Management.UpdateBrandingPhoneProviderRequestContent;

// Same read-only metadata as create's own list - unlike phone-templates, "name" itself is NOT
// stripped here: UpdateBrandingPhoneProviderRequestContent allows changing it (confirmed via the
// SDK's own type), unlike phone templates' immutable "type".
const STRIPPED_UPDATE_FIELDS = [
  "id",
  "tenant",
  "channel",
  "created_at",
  "updated_at",
] as const;

// https://auth0.com/docs/api/management/v2/branding/patch-phone-providers-by-id
export function buildUpdatePhoneProviderRequest(
  id: string,
  params: UpdatePhoneProviderParams & {
    id?: string;
    tenant?: string;
    channel?: string;
    created_at?: string;
    updated_at?: string;
  },
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:phone_providers"], scopes);
  return {
    method: "PATCH",
    path: `/branding/phone/providers/${encodeURIComponent(id)}`,
    body: stripFields(
      params as Record<string, unknown>,
      STRIPPED_UPDATE_FIELDS,
      "update-phone-provider"
    ),
  };
}
