import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/prompts/get-custom-text-by-language
export function buildGetPromptCustomTextRequest(
  prompt: string,
  language: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:prompts"], scopes);
  return {
    method: "GET",
    path: `/prompts/${encodeURIComponent(prompt)}/custom-text/${encodeURIComponent(language)}`,
  };
}
