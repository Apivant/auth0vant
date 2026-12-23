import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/risk-assessment/get-risk-assessments-settings-new-device
export function buildGetRiskAssessmentsSettingsNewDeviceRequest(
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:attack_protection"], scopes);
  return { method: "GET", path: "/risk-assessments/settings/new-device" };
}
