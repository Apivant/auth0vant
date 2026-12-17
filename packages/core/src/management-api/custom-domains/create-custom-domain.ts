import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateCustomDomainParams = Management.CreateCustomDomainRequestContent;
export type CustomDomain = Management.CustomDomain;

// Fields a pulled/copied custom domain record has (CustomDomain's own shape) that
// CreateCustomDomainRequestContent doesn't accept - confirmed by diffing the two SDK types
// directly. created_at is included despite not being in the SDK's own CustomDomain type - the
// live API returns it on get/list anyway (confirmed against an actual pulled record), and rejects
// it back on create.
const STRIPPED_CREATE_FIELDS = [
  "custom_domain_id",
  "primary",
  "is_default",
  "status",
  "origin_domain_name",
  "verification",
  "certificate",
  "created_at",
] as const;

// https://auth0.com/docs/api/management/v2/custom-domains/post-custom-domains
export function buildCreateCustomDomainRequest(
  params: CreateCustomDomainParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:custom_domains"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-custom-domain"
  );

  return {
    method: "POST",
    path: "/custom-domains",
    body,
  };
}
