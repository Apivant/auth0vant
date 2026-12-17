import type { Management } from "auth0";
import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaFactorsRequest } from "./get-factors.js";
import { buildUpdateMfaFactorRequest } from "./update-factor.js";
import type { UpdateMfaFactorParams } from "./update-factor.js";

export type { UpdateMfaFactorParams } from "./update-factor.js";

export function createMfaFactorsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<unknown[]> =>
      client.request<unknown[]>(buildGetMfaFactorsRequest(scopes)),
    // One call per factor, not one call for the whole array - see update-factor.ts.
    update: async (
      name: Management.GuardianFactorNameEnum,
      params: UpdateMfaFactorParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateMfaFactorRequest(name, params, scopes)
      ),
  };
}
