import type { ManagementApiClient } from "../api-client.js";
import { buildGetRiskAssessmentsSettingsNewDeviceRequest } from "./get-risk-assessments-settings-new-device.js";
import { buildUpdateRiskAssessmentsSettingsNewDeviceRequest } from "./update-risk-assessments-settings-new-device.js";
import type { UpdateRiskAssessmentsSettingsNewDeviceParams } from "./update-risk-assessments-settings-new-device.js";

export { buildGetRiskAssessmentsSettingsNewDeviceRequest } from "./get-risk-assessments-settings-new-device.js";
export { buildUpdateRiskAssessmentsSettingsNewDeviceRequest } from "./update-risk-assessments-settings-new-device.js";
export type { UpdateRiskAssessmentsSettingsNewDeviceParams } from "./update-risk-assessments-settings-new-device.js";

export function createRiskAssessmentsSettingsNewDeviceNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetRiskAssessmentsSettingsNewDeviceRequest(scopes)
      ),
    update: async (
      params: UpdateRiskAssessmentsSettingsNewDeviceParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateRiskAssessmentsSettingsNewDeviceRequest(params, scopes)
      ),
  };
}
