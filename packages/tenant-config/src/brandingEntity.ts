import { strict as assert } from "node:assert";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { UpdateBrandingParams } from "auth0vant/packages/core/src/management-api/branding-settings/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { updateBrandingTheme } from "./brandingThemeEntity.js";

// Groups two independent Management API resources under one local "branding" directory -
// GET/PATCH /branding (branding settings: colors/favicon_url/logo_url/font, the Classic
// Universal Login experience) and the theme (GET /branding/themes/default plus create/update, the
// New Universal Login Experience - see brandingThemeEntity.ts). Same reasoning mfaEntity.ts
// already established for Guardian/MFA's own disparate sub-resources: neither has a meaningful id
// of its own, so each gets one synthesized here, purely so they can share one "branding"
// entity/directory and be addressed/pulled/pushed individually, same role client_id/id plays for
// every other list-type entity in this registry. Unlike MFA's ~10 sub-resources, there are only
// ever two here, and both are always worth checking - this isn't expected to grow.
const BRANDING_RECORD_IDS = ["settings", "theme"] as const;

type BrandingRecordId = (typeof BRANDING_RECORD_IDS)[number];

function isBrandingRecordId(id: string): id is BrandingRecordId {
  return (BRANDING_RECORD_IDS as readonly string[]).includes(id);
}

async function fetchBrandingRecord(
  api: Auth0ManagementApiClient,
  id: BrandingRecordId
): Promise<Record<string, unknown>> {
  switch (id) {
    case "settings":
      return { id, ...(await api.branding.get()) };
    case "theme":
      return { id, ...(await api.brandingThemes.get()) };
  }
}

// A theme 404s when nothing's configured yet on this tenant (branding-themes/index.ts already
// normalizes a 400 - "Universal Login customization not enabled" - into the same 404, so this one
// check covers both) - skipped the same way an unconfigured MFA sub-resource is, not a real
// error. Branding settings always exists, so this is never hit for "settings" in practice -
// checked the same way regardless, for consistency with mfaEntity.ts's own isUnconfiguredMfaError.
function isUnconfiguredBrandingError(err: unknown): boolean {
  return err instanceof ManagementApiError && err.status === 404;
}

// One record per sub-resource this tenant actually has configured - what pullEntity.ts's bulk
// pull calls for the "branding" entity. Fetched in parallel since these are independent GET calls
// with no relationship to each other.
export async function listBrandingRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const results = await Promise.all(
    BRANDING_RECORD_IDS.map(async (id) => {
      try {
        return await fetchBrandingRecord(api, id);
      } catch (err) {
        if (isUnconfiguredBrandingError(err)) return null;
        throw err;
      }
    })
  );
  return results.filter((record): record is Record<string, unknown> => record !== null);
}

// Re-fetches just the one sub-resource a local file already represents - pullSingleFile's
// "refresh one file" path, same as mfaEntity.ts's getMfaRecord. Lets a 404 propagate as-is (the
// single-file pull path handles that one layer up, same as every other entity).
export async function getBrandingRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  assert(isBrandingRecordId(id), `Unknown branding record "${id}"`);
  return fetchBrandingRecord(api, id);
}

// `body` is the whole local record (synthetic id included) - stripped before sending, same as
// mfaEntity.ts's updateMfaRecord. "theme" defers entirely to updateBrandingTheme's own
// get-or-create branching (see brandingThemeEntity.ts) rather than duplicating it here.
export async function updateBrandingRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  assert(isBrandingRecordId(id), `Unknown branding record "${id}"`);
  const { id: _id, ...rest } = body;

  if (id === "theme") {
    return { id, ...(await updateBrandingTheme(api, rest)) };
  }

  return {
    id,
    ...(await api.branding.update(rest as unknown as UpdateBrandingParams)),
  };
}
