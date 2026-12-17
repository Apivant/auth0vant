import type { ManagementApiClient } from "../api-client.js";
import { buildGetPromptPartialsRequest } from "./get-prompt-partials.js";
import { buildSetPromptPartialsRequest } from "./set-prompt-partials.js";
import type { PromptPartialsScreens } from "./set-prompt-partials.js";

export { buildGetPromptPartialsRequest } from "./get-prompt-partials.js";
export { buildSetPromptPartialsRequest } from "./set-prompt-partials.js";
export type {
  PromptPartialsScreens,
  PromptPartialsInsertionPoints,
} from "./set-prompt-partials.js";

export function createPromptPartialsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (prompt: string, scopes = defaultScopes): Promise<PromptPartialsScreens> =>
      client.request<PromptPartialsScreens>(
        buildGetPromptPartialsRequest(prompt, scopes)
      ),
    // PUT returns no body (204) - there's nothing to re-fetch, so the written record is just the
    // screens that were sent, matching what a plain get() would read back afterward.
    set: async (
      prompt: string,
      screens: PromptPartialsScreens,
      scopes = defaultScopes
    ): Promise<PromptPartialsScreens> => {
      await client.request<void>(buildSetPromptPartialsRequest(prompt, screens, scopes));
      return screens;
    },
  };
}
