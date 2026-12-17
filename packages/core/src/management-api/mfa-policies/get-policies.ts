import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/get-policies
//
// The response is a bare array (e.g. ["all-applications"] or []), not wrapped in an object.
export function buildGetMfaPoliciesRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:mfa_policies"], scopes);
  return { method: "GET", path: "/guardian/policies" };
}
