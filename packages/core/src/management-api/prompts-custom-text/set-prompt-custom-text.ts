import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// A prompt's custom text for one language, keyed by screen then by the screen's own text keys -
// e.g. { "login": { "title": "Welcome" } }.
export type PromptCustomTextByScreen = Record<string, Record<string, string>>;

// https://auth0.com/docs/api/management/v2/prompts/put-custom-text-by-language
export function buildSetPromptCustomTextRequest(
  prompt: string,
  language: string,
  body: PromptCustomTextByScreen,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:prompts"], scopes);
  return {
    method: "PUT",
    path: `/prompts/${encodeURIComponent(prompt)}/custom-text/${encodeURIComponent(language)}`,
    body,
  };
}
