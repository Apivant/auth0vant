import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type SetDefaultCustomDomainParams =
  Management.SetDefaultCustomDomainRequestContent;

// https://auth0.com/docs/api/management/v2/custom-domains/patch-custom-domains-by-id (the
// /custom-domains/default alias, not the per-id endpoint update-custom-domain.ts builds) - called
// from entityRegistry.ts's publishAfterWrite whenever a pushed record's own `is_default` is true,
// same shape as auth0-deploy-cli's own processChanges step for this entity.
export function buildSetDefaultCustomDomainRequest(
  params: SetDefaultCustomDomainParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:custom_domains"], scopes);
  return {
    method: "PATCH",
    path: "/custom-domains/default",
    body: params,
  };
}
