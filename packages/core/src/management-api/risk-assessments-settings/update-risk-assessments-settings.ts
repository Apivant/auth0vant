import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateRiskAssessmentsSettingsParams =
  Management.UpdateRiskAssessmentsSettingsRequestContent;

// https://auth0.com/docs/api/management/v2/risk-assessment/patch-risk-assessments-settings
export function buildUpdateRiskAssessmentsSettingsRequest(
  params: UpdateRiskAssessmentsSettingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/risk-assessments/settings",
    body: params as unknown as Record<string, unknown>,
  };
}
