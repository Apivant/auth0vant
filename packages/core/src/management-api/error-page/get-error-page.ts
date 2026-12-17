import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { buildGetSettingsRequest } from "../settings/get-settings.js";

export type ErrorPage = Management.TenantSettingsErrorPage;

// Reuses /tenants/settings' own GET directly - settings/index.ts's own get() always strips
// error_page before returning (see settings/exportFields.ts), so this deliberately bypasses that
// namespace rather than going through it. requireScopes(["read:tenant_settings"], ...) is
// inherited for free from buildGetSettingsRequest itself.
export async function getErrorPage(
  client: ManagementApiClient,
  scopes?: string[]
): Promise<ErrorPage> {
  const settings = await client.request<Record<string, unknown>>(
    buildGetSettingsRequest(scopes)
  );
  return (settings.error_page as ErrorPage | undefined) ?? {};
}
