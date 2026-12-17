import type { ManagementApiClient } from "../api-client.js";
import { buildGetCaptchaRequest } from "./get-captcha.js";
import { buildUpdateCaptchaRequest } from "./update-captcha.js";
import type { UpdateCaptchaParams } from "./update-captcha.js";

export { buildGetCaptchaRequest } from "./get-captcha.js";
export { buildUpdateCaptchaRequest } from "./update-captcha.js";
export type { UpdateCaptchaParams } from "./update-captcha.js";

export function createAttackProtectionCaptchaNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetCaptchaRequest(scopes)),
    update: async (
      params: UpdateCaptchaParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildUpdateCaptchaRequest(params, scopes)),
  };
}
