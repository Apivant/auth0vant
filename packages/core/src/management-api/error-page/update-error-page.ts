import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { buildUpdateSettingsRequest } from "../settings/update-settings.js";

export type UpdateErrorPageParams = Management.TenantSettingsErrorPage;

// Reuses /tenants/settings' own PATCH directly, scoped to just the error_page key - settings/
// index.ts's own update() always strips error_page from what it returns (see settings/
// exportFields.ts), so this deliberately bypasses that namespace rather than going through it.
// PATCH /tenants/settings returns the full updated settings (200, not 204), so no extra GET is
// needed here. requireScopes(["update:tenant_settings"], ...) is inherited for free from
// buildUpdateSettingsRequest itself.
export async function updateErrorPage(
  client: ManagementApiClient,
  params: UpdateErrorPageParams,
  scopes?: string[]
): Promise<UpdateErrorPageParams> {
  const settings = await client.request<Record<string, unknown>>(
    buildUpdateSettingsRequest({ error_page: params }, scopes)
  );
  return (settings.error_page as UpdateErrorPageParams | undefined) ?? {};
}
