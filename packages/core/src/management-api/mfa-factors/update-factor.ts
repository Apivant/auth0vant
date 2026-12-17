import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/put-factors
//
// Unlike every other mfa-* update, this isn't one call for the whole local record - factors.json
// holds the full array, but Auth0 only accepts enable/disable one factor at a time (no bulk PUT),
// so mfaEntity.ts's updateMfaRecord calls this once per factor in the array.
export type UpdateMfaFactorParams = Management.SetGuardianFactorRequestContent;

export function buildUpdateMfaFactorRequest(
  name: Management.GuardianFactorNameEnum,
  params: UpdateMfaFactorParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:guardian_factors"], scopes);
  return {
    method: "PUT",
    path: `/guardian/factors/${name}`,
    body: params as unknown as Record<string, unknown>,
  };
}
