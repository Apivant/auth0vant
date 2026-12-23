import type { ManagementApiClient } from "../api-client.js";
import { buildGetPromptsSettingsRequest } from "./get-settings.js";
import type { PromptsSettings } from "./get-settings.js";
import { buildUpdatePromptsSettingsRequest } from "./update-settings.js";
import type { UpdatePromptsSettingsParams } from "./update-settings.js";

export { buildGetPromptsSettingsRequest } from "./get-settings.js";
export type { PromptsSettings } from "./get-settings.js";
export { buildUpdatePromptsSettingsRequest } from "./update-settings.js";
export type { UpdatePromptsSettingsParams } from "./update-settings.js";

// A tenant-wide singleton - no id, no list/create/delete, just a get/update pair against one
// fixed resource (see get-settings.ts's own comment on how this differs from both "settings" and
// "prompts-partials"/"prompts-text").
export const isSingleton = true;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createPromptsSettingsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<PromptsSettings> =>
      client.request<PromptsSettings>(buildGetPromptsSettingsRequest(scopes)),
    update: async (
      params: UpdatePromptsSettingsParams,
      scopes = defaultScopes
    ): Promise<PromptsSettings> =>
      client.request<PromptsSettings>(buildUpdatePromptsSettingsRequest(params, scopes)),
  };
}
