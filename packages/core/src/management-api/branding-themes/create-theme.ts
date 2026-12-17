import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateBrandingThemeParams = Management.CreateBrandingThemeRequestContent;
export type BrandingTheme = Management.GetBrandingThemeResponseContent;

// `themeId` is the one field a pulled/copied theme record has that
// CreateBrandingThemeRequestContent doesn't accept - confirmed by diffing
// GetBrandingThemeResponseContent against CreateBrandingThemeRequestContent directly (both have
// identical borders/colors/displayName/fonts/identifiers/page_background/widget; themeId is
// server-assigned and only ever on the response).
const STRIPPED_CREATE_FIELDS = ["themeId"] as const;

// https://auth0.com/docs/api/management/v2/branding/post-branding-theme
//
// Note: the API's own scope for this is "update:branding", not a dedicated create scope - same
// as update-theme.ts (confirmed via the OpenAPI reference, not assumed).
export function buildCreateThemeRequest(
  params: CreateBrandingThemeParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:branding"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-theme"
  );

  return {
    method: "POST",
    path: "/branding/themes",
    body,
  };
}
