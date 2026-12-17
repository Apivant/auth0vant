import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/get-message-types
export function buildGetMfaPhoneMessageTypesRequest(
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:guardian_factors"], scopes);
  return { method: "GET", path: "/guardian/factors/phone/message-types" };
}
