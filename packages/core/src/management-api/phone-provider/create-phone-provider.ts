import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreatePhoneProviderParams =
  Management.CreateBrandingPhoneProviderRequestContent;

// Fields a pulled/copied record has that CreateBrandingPhoneProviderRequestContent doesn't accept
// at all - id/tenant/channel/created_at/updated_at are server-assigned, read-only metadata
// (confirmed by diffing GetBrandingPhoneProviderResponseContent against this request type
// directly).
const STRIPPED_CREATE_FIELDS = [
  "id",
  "tenant",
  "channel",
  "created_at",
  "updated_at",
] as const;

// https://auth0.com/docs/api/management/v2/branding/post-phone-providers
export function buildCreatePhoneProviderRequest(
  params: CreatePhoneProviderParams & {
    id?: string;
    tenant?: string;
    channel?: string;
    created_at?: string;
    updated_at?: string;
  },
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:phone_providers"], scopes);
  return {
    method: "POST",
    path: "/branding/phone/providers",
    // Cast goes through `unknown` first - CreatePhoneProviderParams has required fields
    // (name/credentials), which TS won't allow a direct Record<string, unknown> cast from.
    body: stripFields(
      params as unknown as Record<string, unknown>,
      STRIPPED_CREATE_FIELDS,
      "create-phone-provider"
    ),
  };
}
