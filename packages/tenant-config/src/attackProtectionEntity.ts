import { strict as assert } from "node:assert";
import { ManagementApiError, debugLog } from "auth0vant/packages/core/src/index.js";
import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// Attack Protection is six independent GET/PATCH endpoints (bot detection, breached password
// detection, brute force protection, captcha, phone provider protection, suspicious IP
// throttling), each its own fixed resource with no id of its own - same shape as Guardian/MFA's
// own disparate sub-resources (see mfaEntity.ts). Every record here gets a synthetic id, purely so
// these can share one "attack-protection" entity/directory and be addressed/pulled/pushed
// individually the same way clients or actions already are.
const ATTACK_PROTECTION_RECORD_IDS = [
  "bot-detection",
  "breached-password-detection",
  "brute-force-protection",
  "captcha",
  "phone-provider-protection",
  "suspicious-ip-throttling",
] as const;

type AttackProtectionRecordId = (typeof ATTACK_PROTECTION_RECORD_IDS)[number];

function isAttackProtectionRecordId(id: string): id is AttackProtectionRecordId {
  return (ATTACK_PROTECTION_RECORD_IDS as readonly string[]).includes(id);
}

// Dispatches to the one core management-api module this id actually belongs to.
async function fetchAttackProtectionRecord(
  api: Auth0ManagementApiClient,
  id: AttackProtectionRecordId
): Promise<Record<string, unknown>> {
  switch (id) {
    case "bot-detection":
      return { id, ...(await api.attackProtectionBotDetection.get()) };
    case "breached-password-detection":
      return { id, ...(await api.attackProtectionBreachedPasswordDetection.get()) };
    case "brute-force-protection":
      return { id, ...(await api.attackProtectionBruteForceProtection.get()) };
    case "captcha":
      return { id, ...(await api.attackProtectionCaptcha.get()) };
    case "phone-provider-protection":
      return { id, ...(await api.attackProtectionPhoneProviderProtection.get()) };
    case "suspicious-ip-throttling":
      return { id, ...(await api.attackProtectionSuspiciousIpThrottling.get()) };
  }
}

// A 404/403 means this sub-resource isn't available on this tenant's plan (phone-provider-
// protection is the newest of the six and the most likely to be gated) - skipped rather than
// failing the whole pull, same reasoning as mfaEntity.ts's own isUnconfiguredMfaError.
function isUnconfiguredAttackProtectionError(err: unknown): boolean {
  return err instanceof ManagementApiError && (err.status === 404 || err.status === 403);
}

// One record per sub-resource this tenant actually has available - what pullEntity.ts's bulk pull
// calls for the "attack-protection" entity. These are independent GET calls with no relationship
// to each other, but bounded to DEFAULT_CONCURRENCY_LIMIT at a time rather than all at once - see
// concurrency.ts's own comment on why an unbounded burst is worse than it sounds.
export async function listAttackProtectionRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const results = await mapWithConcurrency(
    ATTACK_PROTECTION_RECORD_IDS,
    DEFAULT_CONCURRENCY_LIMIT,
    async (id) => {
      try {
        return await fetchAttackProtectionRecord(api, id);
      } catch (err) {
        if (isUnconfiguredAttackProtectionError(err)) {
          debugLog(
            `[attack-protection] skipping "${id}" - ${(err as ManagementApiError).message}`
          );
          return null;
        }
        throw err;
      }
    }
  );
  return results.filter((record): record is Record<string, unknown> => record !== null);
}

// Re-fetches just the one sub-resource a local file already represents - pullSingleFile's "refresh
// one file" path, so refreshing e.g. "captcha.json" alone never re-pulls the other five.
export async function getAttackProtectionRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  assert(isAttackProtectionRecordId(id), `Unknown attack-protection record id "${id}"`);
  return fetchAttackProtectionRecord(api, id);
}

// Captcha's provider objects (arkose/hcaptcha/friendly_captcha/recaptcha_enterprise/
// recaptcha_v2) each carry a write-only secret the GET response never echoes back - confirmed on
// the SDK's own types (see attack-protection-captcha/update-captcha.ts's own comment). Whatever
// was just sent for a provider key is merged back over that same key in the response (sent wins,
// same reasoning as emailProviderEntity.ts's own credentials merge), so a pushed secret never
// looks like it silently disappeared from the record written back to disk.
const CAPTCHA_PROVIDER_KEYS = [
  "arkose",
  "auth_challenge",
  "hcaptcha",
  "friendly_captcha",
  "recaptcha_enterprise",
  "recaptcha_v2",
  "simple_captcha",
] as const;

function mergeCaptchaSecrets(
  sent: Record<string, unknown>,
  response: Record<string, unknown>
): Record<string, unknown> {
  const merged = { ...response };
  for (const key of CAPTCHA_PROVIDER_KEYS) {
    const sentProvider = sent[key];
    if (sentProvider && typeof sentProvider === "object") {
      merged[key] = {
        ...(merged[key] as Record<string, unknown> | undefined),
        ...(sentProvider as Record<string, unknown>),
      };
    }
  }
  return merged;
}

// Dispatches a push to the matching core management-api module - the mirror of
// fetchAttackProtectionRecord above. `body` is the whole local record (synthetic id included),
// so every branch strips that first.
export async function updateAttackProtectionRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  assert(isAttackProtectionRecordId(id), `Unknown attack-protection record id "${id}"`);
  const { id: _id, ...fields } = body;

  switch (id) {
    case "bot-detection":
      return {
        id,
        ...(await api.attackProtectionBotDetection.update(
          fields as unknown as Parameters<
            typeof api.attackProtectionBotDetection.update
          >[0]
        )),
      };
    case "breached-password-detection":
      return {
        id,
        ...(await api.attackProtectionBreachedPasswordDetection.update(
          fields as unknown as Parameters<
            typeof api.attackProtectionBreachedPasswordDetection.update
          >[0]
        )),
      };
    case "brute-force-protection":
      return {
        id,
        ...(await api.attackProtectionBruteForceProtection.update(
          fields as unknown as Parameters<
            typeof api.attackProtectionBruteForceProtection.update
          >[0]
        )),
      };
    case "captcha": {
      const response = await api.attackProtectionCaptcha.update(
        fields as unknown as Parameters<typeof api.attackProtectionCaptcha.update>[0]
      );
      return { id, ...mergeCaptchaSecrets(fields, response) };
    }
    case "phone-provider-protection":
      return {
        id,
        ...(await api.attackProtectionPhoneProviderProtection.update(
          fields as unknown as Parameters<
            typeof api.attackProtectionPhoneProviderProtection.update
          >[0]
        )),
      };
    case "suspicious-ip-throttling":
      return {
        id,
        ...(await api.attackProtectionSuspiciousIpThrottling.update(
          fields as unknown as Parameters<
            typeof api.attackProtectionSuspiciousIpThrottling.update
          >[0]
        )),
      };
  }
}
