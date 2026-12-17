import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateBrandingParams = Management.UpdateBrandingRequestContent;

// https://auth0.com/docs/api/management/v2/branding/patch-branding
//
// No field stripping needed - confirmed by diffing GetBrandingResponseContent against
// UpdateBrandingRequestContent directly: both have exactly the same four fields
// (colors/favicon_url/logo_url/font), nothing read-only in between. A pulled record round-trips
// as-is.
export function buildUpdateBrandingRequest(
  params: UpdateBrandingParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:branding"], scopes);
  return { method: "PATCH", path: "/branding", body: params };
}
