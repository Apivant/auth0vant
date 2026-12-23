import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdatePromptsSettingsParams = Management.UpdateSettingsRequestContent;

// https://auth0.com/docs/api/management/v2/prompts/patch-prompts
export function buildUpdatePromptsSettingsRequest(
  params: UpdatePromptsSettingsParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:prompts"], scopes);
  return {
    method: "PATCH",
    path: "/prompts",
    body: params as unknown as Record<string, unknown>,
  };
}
