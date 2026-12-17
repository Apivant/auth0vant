import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { buildGetBrandingRequest } from "./get-branding.js";
import { buildUpdateBrandingRequest } from "./update-branding.js";
import type { UpdateBrandingParams } from "./update-branding.js";

export { buildGetBrandingRequest } from "./get-branding.js";
export { buildUpdateBrandingRequest } from "./update-branding.js";
export type { UpdateBrandingParams } from "./update-branding.js";

export type BrandingSettings = Management.GetBrandingResponseContent;

// Branding settings is a tenant-wide singleton - no id, no list/create/delete, just a get/update
// pair against one fixed resource (colors/favicon_url/logo_url/font) - the Classic Universal
// Login experience's config, not to be confused with the separate, much more granular
// branding-themes/ module (the New Universal Login Experience's theme). The two are independent
// API resources with no automatic sync between them - see
// packages/tenant-config/src/brandingEntity.ts for how this project groups them under one
// "branding" entity anyway (sibling local files, not shared data).
export function createBrandingNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<BrandingSettings> =>
      client.request<BrandingSettings>(buildGetBrandingRequest(scopes)),
    update: async (params: UpdateBrandingParams, scopes = defaultScopes) =>
      client.request<BrandingSettings>(buildUpdateBrandingRequest(params, scopes)),
  };
}
