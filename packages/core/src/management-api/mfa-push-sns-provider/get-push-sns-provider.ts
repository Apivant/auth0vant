import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/guardian/get-sns-provider
//
// AWS SNS's secret access key is never echoed back by this GET - only the ARNs/region/access key id.
export function buildGetMfaPushSnsProviderRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:guardian_factors"], scopes);
  return { method: "GET", path: "/guardian/factors/push-notification/providers/sns" };
}
