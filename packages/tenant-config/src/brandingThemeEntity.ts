import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type {
  CreateBrandingThemeParams,
  UpdateBrandingThemeParams,
} from "auth0vant/packages/core/src/management-api/branding-themes/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// Branding themes have separate create/update endpoints, but there's only ever one theme per
// tenant (see management-api/branding-themes/README.md) - this is the get-or-create branching
// that reconciles the two into a single logical "there's exactly one" record. Called from
// entityRegistry.ts's "branding-theme" update() closure, the only write path a singleton ever
// uses (see pushEntity.ts's isExistingRecord).
export async function updateBrandingTheme(
  api: Auth0ManagementApiClient,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  // themeId is real response data (kept in local config the same way settings/universal-login-
  // template keep their own read-only fields for reference), but neither create nor update
  // accepts it - stripped here once rather than in both branches below.
  const { themeId: _themeId, ...payload } = body;

  let current: Record<string, unknown> | undefined;
  try {
    current = (await api.brandingThemes.get()) as unknown as Record<string, unknown>;
  } catch (err) {
    if (!(err instanceof ManagementApiError && err.status === 404)) throw err;
  }

  if (current) {
    return (await api.brandingThemes.update(
      current.themeId as string,
      payload as unknown as UpdateBrandingThemeParams
    )) as unknown as Record<string, unknown>;
  }

  return (await api.brandingThemes.create(
    payload as unknown as CreateBrandingThemeParams
  )) as unknown as Record<string, unknown>;
}
