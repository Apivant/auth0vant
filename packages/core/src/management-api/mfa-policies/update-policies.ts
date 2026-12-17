import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-policies
export type UpdateMfaPoliciesParams = Management.SetGuardianPoliciesRequestContent;

export function buildUpdateMfaPoliciesRequest(
  params: UpdateMfaPoliciesParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:mfa_policies"], scopes);
  return {
    method: "PUT",
    path: "/guardian/policies",
    body: params as unknown as Record<string, unknown>[],
  };
}
