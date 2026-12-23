import type { ManagementApiClient } from "../api-client.js";
import { buildGetRiskAssessmentsSettingsRequest } from "./get-risk-assessments-settings.js";
import { buildUpdateRiskAssessmentsSettingsRequest } from "./update-risk-assessments-settings.js";
import type { UpdateRiskAssessmentsSettingsParams } from "./update-risk-assessments-settings.js";

export { buildGetRiskAssessmentsSettingsRequest } from "./get-risk-assessments-settings.js";
export { buildUpdateRiskAssessmentsSettingsRequest } from "./update-risk-assessments-settings.js";
export type { UpdateRiskAssessmentsSettingsParams } from "./update-risk-assessments-settings.js";

export function createRiskAssessmentsSettingsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetRiskAssessmentsSettingsRequest(scopes)
      ),
    update: async (
      params: UpdateRiskAssessmentsSettingsParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateRiskAssessmentsSettingsRequest(params, scopes)
      ),
  };
}
