import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-message-types
export type UpdateMfaPhoneMessageTypesParams =
  Management.SetGuardianFactorPhoneMessageTypesRequestContent;

export function buildUpdateMfaPhoneMessageTypesRequest(
  params: UpdateMfaPhoneMessageTypesParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:guardian_factors"], scopes);
  return {
    method: "PUT",
    path: "/guardian/factors/phone/message-types",
    body: params as unknown as Record<string, unknown>,
  };
}
