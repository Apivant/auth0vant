import type { ManagementApiClient } from "../api-client.js";
import { buildGetPromptCustomTextRequest } from "./get-prompt-custom-text.js";
import { buildSetPromptCustomTextRequest } from "./set-prompt-custom-text.js";
import type { PromptCustomTextByScreen } from "./set-prompt-custom-text.js";

export { buildGetPromptCustomTextRequest } from "./get-prompt-custom-text.js";
export { buildSetPromptCustomTextRequest } from "./set-prompt-custom-text.js";
export type { PromptCustomTextByScreen } from "./set-prompt-custom-text.js";

export function createPromptsCustomTextNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (
      prompt: string,
      language: string,
      scopes = defaultScopes
    ): Promise<PromptCustomTextByScreen> =>
      client.request<PromptCustomTextByScreen>(
        buildGetPromptCustomTextRequest(prompt, language, scopes)
      ),
    // PUT returns no body (204) - there's nothing to re-fetch, so the written record is just the
    // body that was sent, matching what a plain get() would read back afterward.
    set: async (
      prompt: string,
      language: string,
      body: PromptCustomTextByScreen,
      scopes = defaultScopes
    ): Promise<PromptCustomTextByScreen> => {
      await client.request<void>(
        buildSetPromptCustomTextRequest(prompt, language, body, scopes)
      );
      return body;
    },
  };
}
