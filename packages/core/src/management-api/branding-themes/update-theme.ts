import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type UpdateBrandingThemeParams = Management.UpdateBrandingThemeRequestContent;
export type BrandingTheme = Management.GetBrandingThemeResponseContent;

// Same reasoning as create-theme.ts's own STRIPPED_CREATE_FIELDS - UpdateBrandingThemeRequestContent
// has the identical shape, minus themeId.
const STRIPPED_UPDATE_FIELDS = ["themeId"] as const;

// https://auth0.com/docs/api/management/v2/branding/patch-branding-theme
export function buildUpdateThemeRequest(
  themeId: string,
  params: UpdateBrandingThemeParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:branding"], scopes);

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-theme"
  );

  return {
    method: "PATCH",
    path: `/branding/themes/${encodeURIComponent(themeId)}`,
    body,
  };
}
