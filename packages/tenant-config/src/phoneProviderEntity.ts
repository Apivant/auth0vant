import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type {
  CreatePhoneProviderParams,
  UpdatePhoneProviderParams,
} from "auth0vant/packages/core/src/management-api/phone-provider/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// Auth0 only allows one phone provider per tenant in practice (confirmed via auth0-deploy-cli's
// own PhoneProviderHandler, which warns if more) - this project treats it as a singleton the same
// way email-provider is, even though the underlying API is list-based (no fixed path, just
// list()/create()/get(id)/update(id)/delete(id) - see management-api/phone-provider/README.md).
async function fetchCurrentPhoneProvider(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown> | undefined> {
  const providers = await api.phoneProvider.list();
  return providers[0] as unknown as Record<string, unknown> | undefined;
}

// Synthesizes the same 404 shape a dedicated "get the current one" endpoint would throw -
// pullEntity.ts's singleton branch (and every other singleton here) already knows how to treat
// that as "nothing configured," the same way branding-ulp/email-provider's own real 404s already
// do - there's no real per-tenant GET for this resource, only list(), which just answers with an
// empty array instead of ever 404ing itself.
export async function getPhoneProviderRecord(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>> {
  const current = await fetchCurrentPhoneProvider(api);
  if (!current) {
    throw new ManagementApiError(
      404,
      "/branding/phone/providers",
      "No phone provider configured"
    );
  }
  return current;
}

// Only drops a blank/missing string sub-field, never the whole object just because it ends up
// empty - unlike email-provider's own cleanCredentials, "custom"'s own credentials shape is
// legitimately `{}` (confirmed via the SDK's own CustomProviderCredentials, an empty interface),
// so an empty object here can be a real, complete value rather than "nothing filled in yet." A
// local record with no "credentials" key at all (the common case - see this file's own "write-only"
// comment below) is left alone entirely, same reasoning.
function cleanCredentials(value: unknown): Record<string, unknown> | undefined {
  if (value === undefined || value === null || typeof value !== "object") {
    return value as Record<string, unknown> | undefined;
  }
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      ([, fieldValue]) =>
        fieldValue !== "" && fieldValue !== undefined && fieldValue !== null
    )
  );
}

// Get-or-create, mirroring brandingThemeEntity.ts's own updateBrandingTheme - but needs its own
// list()-based existence check first (branding-themes has a real dedicated get() that 404s itself;
// this resource doesn't).
export async function updatePhoneProviderRecord(
  api: Auth0ManagementApiClient,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const current = await fetchCurrentPhoneProvider(api);
  const { id: _id, ...rest } = body;
  const credentials = cleanCredentials(rest.credentials);
  const toSend = credentials !== undefined ? { ...rest, credentials } : rest;

  const response = current
    ? await api.phoneProvider.update(
        current.id as string,
        toSend as UpdatePhoneProviderParams
      )
    : await api.phoneProvider.create(toSend as unknown as CreatePhoneProviderParams);

  // `credentials` is fully write-only here - more so than email-provider's own (confirmed via the
  // SDK's own types: none of GetBrandingPhoneProviderResponseContent/
  // CreateBrandingPhoneProviderResponseContent/UpdateBrandingPhoneProviderResponseContent carry a
  // "credentials" field at all, not even a masked subset) - so whatever was sent is restored
  // wholesale rather than merged field-by-field. remaskPlaceholders (called on whatever this
  // returns, same as every other entity) then turns any resolved ##NAME## placeholder back into
  // that form before it's written locally.
  if (credentials === undefined) return response;
  return { ...response, credentials };
}

// Same real-DELETE-endpoint exception as email-provider (confirmed with the user 2026-12-16,
// same reasoning applied again here) - looks up the current provider's own id first, same as
// update's own get-or-create check, since there's no fixed path to delete against directly. A
// tenant with nothing configured already has nothing to remove - a no-op, not an error.
export async function deletePhoneProviderRecord(
  api: Auth0ManagementApiClient
): Promise<void> {
  const current = await fetchCurrentPhoneProvider(api);
  if (!current) return;
  await api.phoneProvider.delete(current.id as string);
}
