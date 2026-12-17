import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// Each screen's insertion points, keyed by name, each holding real Liquid source - e.g.
// { "form-content-end": "{% if ... %}...{% endif %}" }.
export type PromptPartialsInsertionPoints = Record<string, string>;

// A prompt's partials, keyed by screen name - e.g. { "login": { "form-content-end": "..." } }.
export type PromptPartialsScreens = Record<string, PromptPartialsInsertionPoints>;

// https://auth0.com/docs/api/management/v2/prompts/put-partials
export function buildSetPromptPartialsRequest(
  prompt: string,
  screens: PromptPartialsScreens,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:prompts"], scopes);
  return {
    method: "PUT",
    path: `/prompts/${encodeURIComponent(prompt)}/partials`,
    body: screens,
  };
}
