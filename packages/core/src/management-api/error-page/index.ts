import type { ManagementApiClient } from "../api-client.js";
import { getErrorPage } from "./get-error-page.js";
import type { ErrorPage } from "./get-error-page.js";
import { updateErrorPage } from "./update-error-page.js";
import type { UpdateErrorPageParams } from "./update-error-page.js";

export { getErrorPage } from "./get-error-page.js";
export type { ErrorPage } from "./get-error-page.js";
export { updateErrorPage } from "./update-error-page.js";
export type { UpdateErrorPageParams } from "./update-error-page.js";

// error_page is a sub-object of the tenant-wide settings singleton, not its own API resource - no
// id, no list/create/delete, just a get/update pair, same shape as settings/branding-ulp.
export const isSingleton = true;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the pattern.
export function createErrorPageNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<ErrorPage> =>
      getErrorPage(client, scopes),
    update: async (
      params: UpdateErrorPageParams,
      scopes = defaultScopes
    ): Promise<UpdateErrorPageParams> => updateErrorPage(client, params, scopes),
  };
}
