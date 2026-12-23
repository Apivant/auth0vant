import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateRiskAssessmentsSettingsNewDeviceParams =
  Management.UpdateRiskAssessmentsSettingsNewDeviceRequestContent;

// https://auth0.com/docs/api/management/v2/risk-assessment/patch-risk-assessments-settings-new-device
export function buildUpdateRiskAssessmentsSettingsNewDeviceRequest(
  params: UpdateRiskAssessmentsSettingsNewDeviceParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/risk-assessments/settings/new-device",
    body: params as unknown as Record<string, unknown>,
  };
}
