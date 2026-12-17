import type { Management } from "auth0";

import { ManagementApiError } from "../api-client.js";
import type { ManagementApiClient } from "../api-client.js";
import { buildGetDefaultThemeRequest } from "./get-default-theme.js";
import { buildCreateThemeRequest } from "./create-theme.js";
import type { CreateBrandingThemeParams } from "./create-theme.js";
import { buildUpdateThemeRequest } from "./update-theme.js";
import type { UpdateBrandingThemeParams } from "./update-theme.js";

export { buildGetDefaultThemeRequest } from "./get-default-theme.js";
export { buildCreateThemeRequest } from "./create-theme.js";
export type { CreateBrandingThemeParams } from "./create-theme.js";
export { buildUpdateThemeRequest } from "./update-theme.js";
export type { UpdateBrandingThemeParams } from "./update-theme.js";

export type BrandingTheme = Management.GetBrandingThemeResponseContent;

// The branding theme is a tenant-wide singleton - at most one per tenant, discoverable only via
// getDefault() (there's no list()). Unlike settings/branding-ulp, there genuinely are separate
// create/update endpoints - see packages/tenant-config/src/brandingThemeEntity.ts for the
// get-or-create branching that reconciles that with a single logical "there's exactly one" record.
export const isSingleton = true;

export function createBrandingThemesNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    // A 404 means no theme has ever been created on this tenant yet - thrown as-is, a real
    // ManagementApiError, so brandingEntity.ts's own 404-skip (the same "sub-resource isn't
    // configured, skip it" pattern mfaEntity.ts already established for Guardian/MFA) already
    // treats it as "nothing to pull" with no change needed there. A 400 means Universal Login
    // customization isn't enabled on this tenant at all (confirmed against auth0-deploy-cli's own
    // getThemes()) - a different reason, but the same practical outcome, so it's normalized to a
    // 404 here rather than teaching every caller a second "nothing to pull" status to check for.
    get: async (scopes = defaultScopes): Promise<BrandingTheme> => {
      try {
        return await client.request<BrandingTheme>(buildGetDefaultThemeRequest(scopes));
      } catch (err) {
        if (err instanceof ManagementApiError && err.status === 400) {
          throw new ManagementApiError(404, "/branding/themes/default", err.message);
        }
        throw err;
      }
    },
    create: async (params: CreateBrandingThemeParams, scopes = defaultScopes) =>
      client.request<BrandingTheme>(buildCreateThemeRequest(params, scopes)),
    update: async (
      themeId: string,
      params: UpdateBrandingThemeParams,
      scopes = defaultScopes
    ) => client.request<BrandingTheme>(buildUpdateThemeRequest(themeId, params, scopes)),
  };
}
