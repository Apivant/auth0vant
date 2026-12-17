import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateCustomDomainParams = Management.UpdateCustomDomainRequestContent;
export type CustomDomain = Management.CustomDomain;

// Fields a pulled/copied custom domain record has that UpdateCustomDomainRequestContent doesn't
// accept - only tls_policy/custom_client_ip_header/domain_metadata/relying_party_identifier are
// actually updatable (confirmed against the SDK's own request type, not assumed). domain/type are
// immutable after creation; verification_method is create-only (never present on a GET response,
// stripped defensively in case one's hand-added to a local file anyway). created_at is included
// despite not being in the SDK's own CustomDomain type - the live API returns it on get/list
// anyway (confirmed against an actual pulled record), and rejects it back on update.
const STRIPPED_UPDATE_FIELDS = [
  "custom_domain_id",
  "domain",
  "primary",
  "is_default",
  "status",
  "type",
  "origin_domain_name",
  "verification",
  "certificate",
  "verification_method",
  "created_at",
] as const;

// https://auth0.com/docs/api/management/v2/custom-domains/patch-custom-domains-by-id
export function buildUpdateCustomDomainRequest(
  id: string,
  params: UpdateCustomDomainParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:custom_domains"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-custom-domain"
  );

  return {
    method: "PATCH",
    path: `/custom-domains/${encodeURIComponent(id)}`,
    body,
  };
}
