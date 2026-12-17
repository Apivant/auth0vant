import type { ManagementApiClient } from "../api-client.js";
import { buildGetMfaPoliciesRequest } from "./get-policies.js";
import { buildUpdateMfaPoliciesRequest } from "./update-policies.js";
import type { UpdateMfaPoliciesParams } from "./update-policies.js";

export type { UpdateMfaPoliciesParams } from "./update-policies.js";

export function createMfaPoliciesNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<unknown[]> =>
      client.request<unknown[]>(buildGetMfaPoliciesRequest(scopes)),
    update: async (
      params: UpdateMfaPoliciesParams,
      scopes = defaultScopes
    ): Promise<unknown[]> =>
      client.request<unknown[]>(buildUpdateMfaPoliciesRequest(params, scopes)),
  };
}
