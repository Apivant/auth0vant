import { strict as assert } from "node:assert";
import { ManagementApiError, debugLog } from "auth0vant/packages/core/src/index.js";
import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// Auth0's Guardian/MFA config is really ~10 independent GET/PUT endpoints (settings, policies,
// factors, and one more per phone/push-notification/email/duo sub-resource), each its own shape -
// not one record a single API call returns. None of them has an id of its own (they're each a
// singleton sub-resource), so every record here gets one tagged on, synthetically, purely so these
// can share one "mfa" entity/directory and be addressed/pulled/pushed individually the same way
// clients or actions already are - same role client_id/id plays for every other list-type entity
// in this registry, just invented locally instead of read from the API.
//
// The SMS/phone equivalents of the provider/selected-provider/templates endpoints below
// (factors.sms.*, factors.phone.getSelectedProvider/getTwilioProvider/getTemplates) are
// deliberately not included - every one of them now 403s with "Insufficient privileges to use
// this deprecated feature. To handle Phone Provider/Templates refer to Tenant Phone Settings" on a
// modern tenant. That newer system is Auth0's branding.phone.providers/templates - a genuinely
// different, full-CRUD resource (list/create/update/delete, potentially several providers at
// once), not a GET/PUT singleton like everything else here - it belongs in its own entity if/when
// this project takes that on, not shoehorned into this one.
const MFA_RECORD_IDS = [
  "settings",
  "policies",
  "factors",
  "email-settings",
  "phone-settings",
  "phone-message-types",
  "push-selected-provider",
  "push-apns-provider",
  "push-sns-provider",
  "duo-settings",
] as const;

type MfaRecordId = (typeof MFA_RECORD_IDS)[number];

function isMfaRecordId(id: string): id is MfaRecordId {
  return (MFA_RECORD_IDS as readonly string[]).includes(id);
}

// Dispatches to the one core management-api module this id actually belongs to. The two
// bare-array responses (policies, factors) are wrapped under their own key so every record stays a
// plain object; every other response is already object-shaped and spread flat.
async function fetchMfaRecord(
  api: Auth0ManagementApiClient,
  id: MfaRecordId
): Promise<Record<string, unknown>> {
  switch (id) {
    case "settings":
      return { id, ...(await api.mfaSettings.get()) };
    case "policies":
      return { id, policies: await api.mfaPolicies.get() };
    case "factors":
      return { id, factors: await api.mfaFactors.get() };
    case "email-settings":
      return { id, ...(await api.mfaEmailSettings.get()) };
    case "phone-settings":
      return { id, ...(await api.mfaPhoneSettings.get()) };
    case "phone-message-types":
      return { id, ...(await api.mfaPhoneMessageTypes.get()) };
    case "push-selected-provider":
      return { id, ...(await api.mfaPushSelectedProvider.get()) };
    case "push-apns-provider":
      return { id, ...(await api.mfaPushApnsProvider.get()) };
    case "push-sns-provider":
      return { id, ...(await api.mfaPushSnsProvider.get()) };
    case "duo-settings":
      return { id, ...(await api.mfaDuoSettings.get()) };
  }
}

// A 404/403 means this sub-resource isn't configured/enabled on this tenant (e.g. no Duo account) -
// skipped rather than failing the whole pull, same as auth0-deploy-cli's own handling of these
// exact endpoints (its isForbiddenFeatureError/404 checks in guardianFactorProviders.ts,
// guardianFactorTemplates.ts, etc).
function isUnconfiguredMfaError(err: unknown): boolean {
  return err instanceof ManagementApiError && (err.status === 404 || err.status === 403);
}

// One record per sub-resource this tenant actually has configured - what pullEntity.ts's bulk pull
// calls for the "mfa" entity. These are independent GET calls with no relationship to each other,
// but bounded to DEFAULT_CONCURRENCY_LIMIT at a time rather than all at once - see concurrency.ts's
// own comment on why an unbounded burst is worse than it sounds.
export async function listMfaRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const results = await mapWithConcurrency(
    MFA_RECORD_IDS,
    DEFAULT_CONCURRENCY_LIMIT,
    async (id) => {
      try {
        return await fetchMfaRecord(api, id);
      } catch (err) {
        if (isUnconfiguredMfaError(err)) {
          debugLog(`[mfa] skipping "${id}" - ${(err as ManagementApiError).message}`);
          return null;
        }
        throw err;
      }
    }
  );
  return results.filter((record): record is Record<string, unknown> => record !== null);
}

// Re-fetches just the one sub-resource a local file already represents - pullSingleFile's "refresh
// one file" path, so refreshing e.g. "factors.json" alone never re-pulls the other 9.
export async function getMfaRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  assert(isMfaRecordId(id), `Unknown mfa record id "${id}"`);
  return fetchMfaRecord(api, id);
}

// Dispatches a push to the matching core management-api module - the mirror of fetchMfaRecord
// above. `body` is the whole local record (synthetic id included), so every branch strips that
// first; "policies" and "factors" also unwrap their own wrapper key back to what the API actually
// expects (a bare array, same as fetchMfaRecord wrapped it on the way in).
//
// "factors" is the one case that isn't a single API call: Auth0 only accepts enable/disable one
// factor at a time (no bulk PUT for the whole array), so every entry gets its own
// mfaFactors.update() call, then the canonical array is re-fetched - there's no single response
// representing "the whole updated array" the way every other sub-resource's own PUT response
// already is.
export async function updateMfaRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  assert(isMfaRecordId(id), `Unknown mfa record id "${id}"`);
  const { id: _id, ...fields } = body;

  switch (id) {
    case "settings":
      return {
        id,
        ...(await api.mfaSettings.update(
          fields as unknown as Parameters<typeof api.mfaSettings.update>[0]
        )),
      };
    case "policies":
      return {
        id,
        policies: await api.mfaPolicies.update(
          fields.policies as unknown as Parameters<typeof api.mfaPolicies.update>[0]
        ),
      };
    case "factors": {
      const factors = fields.factors as { name: string; enabled: boolean }[];
      await mapWithConcurrency(factors, DEFAULT_CONCURRENCY_LIMIT, (factor) =>
        api.mfaFactors.update(
          factor.name as Parameters<typeof api.mfaFactors.update>[0],
          { enabled: factor.enabled }
        )
      );
      return fetchMfaRecord(api, "factors");
    }
    case "email-settings":
      return {
        id,
        ...(await api.mfaEmailSettings.update(
          fields as unknown as Parameters<typeof api.mfaEmailSettings.update>[0]
        )),
      };
    case "phone-settings":
      return {
        id,
        ...(await api.mfaPhoneSettings.update(
          fields as unknown as Parameters<typeof api.mfaPhoneSettings.update>[0]
        )),
      };
    case "phone-message-types":
      return {
        id,
        ...(await api.mfaPhoneMessageTypes.update(
          fields as unknown as Parameters<typeof api.mfaPhoneMessageTypes.update>[0]
        )),
      };
    case "push-selected-provider":
      return {
        id,
        ...(await api.mfaPushSelectedProvider.update(
          fields as unknown as Parameters<typeof api.mfaPushSelectedProvider.update>[0]
        )),
      };
    case "push-apns-provider":
      return {
        id,
        ...(await api.mfaPushApnsProvider.update(
          fields as unknown as Parameters<typeof api.mfaPushApnsProvider.update>[0]
        )),
      };
    case "push-sns-provider":
      return {
        id,
        ...(await api.mfaPushSnsProvider.update(
          fields as unknown as Parameters<typeof api.mfaPushSnsProvider.update>[0]
        )),
      };
    case "duo-settings":
      return {
        id,
        ...(await api.mfaDuoSettings.update(
          fields as unknown as Parameters<typeof api.mfaDuoSettings.update>[0]
        )),
      };
  }
}
