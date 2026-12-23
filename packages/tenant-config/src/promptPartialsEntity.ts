import { strict as assert } from "node:assert";
import { ManagementApiError, debugLog } from "auth0vant/packages/core/src/index.js";
import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type { PromptPartialsScreens } from "auth0vant/packages/core/src/management-api/prompts-partials/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// `/prompts/{prompt}/partials` only supports this fixed set of prompts - confirmed against the
// installed auth0 SDK's own Management.PartialGroupsEnum. There's no "list partials" endpoint, so
// this is synthesized the same way mfaEntity.ts's own MFA_RECORD_IDS is, and each record gets an
// `id` tagged on so these can share one "prompts-partials" entity/directory and be
// addressed/pulled/pushed individually, same role client_id/id plays for every other list-type
// entity in the registry.
const PROMPT_PARTIAL_NAMES = [
  "login",
  "login-id",
  "login-password",
  "login-passwordless",
  "signup",
  "signup-id",
  "signup-password",
  "customized-consent",
  "passkeys",
  "confirmation",
] as const;

type PromptPartialName = (typeof PROMPT_PARTIAL_NAMES)[number];

function isPromptPartialName(id: string): id is PromptPartialName {
  return (PROMPT_PARTIAL_NAMES as readonly string[]).includes(id);
}

// A prompt that's never had partials configured 404s on GET - a real, expected state, not an
// error, same as branding-ulp's own 404 handling.
function isUnconfiguredPartialsError(err: unknown): boolean {
  return err instanceof ManagementApiError && err.status === 404;
}

async function fetchPromptPartialsRecord(
  api: Auth0ManagementApiClient,
  id: PromptPartialName
): Promise<Record<string, unknown>> {
  return { id, ...(await api.promptPartials.get(id)) };
}

// A prompt with nothing configured doesn't always 404 - the endpoint can also answer 200 with an
// empty body (confirmed by auth0-deploy-cli's own handler, which runs every get() response
// through lodash's isEmpty() for exactly this reason). `record` is already `{ id, ...screens }` at
// this point, so "empty" is just "nothing beyond id".
function isUnconfiguredPartialsRecord(record: Record<string, unknown>): boolean {
  return Object.keys(record).length <= 1;
}

// One record per prompt that actually has partials configured - what pullEntity.ts's bulk pull
// calls for the "prompts-partials" entity. These are independent GET calls with no relationship
// to each other, but bounded to DEFAULT_CONCURRENCY_LIMIT at a time rather than all 10 at once -
// confirmed against a real tenant (2026-12-17) that firing all 10 simultaneously can exhaust
// every one's own retry budget together under sustained rate limiting (see concurrency.ts's own
// comment on why an unbounded burst is worse than it sounds).
//
// This endpoint's own documented policy is tight ("burst limit 5, sustained limit 5/minute",
// confirmed 2026-12-22) - a proactive client-side pacer was tried here and reverted: it guarantees
// no 429 but always costs the full ~60s worst case, even on the common case where the bucket
// isn't already near-exhausted (nothing hit this endpoint recently) and all 10 would have sailed
// through in well under a second. Deliberately choosing the fast path plus retry.ts's own
// reactive, header-driven 429 recovery over always-pace-for-the-worst-case - an occasional real
// 429 here waits the correct amount (retryOn429, using that response's own X-RateLimit-Reset)
// rather than every run paying the documented worst case up front.
export async function listPromptPartialsRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const results = await mapWithConcurrency(
    PROMPT_PARTIAL_NAMES,
    DEFAULT_CONCURRENCY_LIMIT,
    async (id) => {
      try {
        const record = await fetchPromptPartialsRecord(api, id);
        if (isUnconfiguredPartialsRecord(record)) {
          debugLog(`[prompts-partials] skipping "${id}" - no partials configured`);
          return null;
        }
        return record;
      } catch (err) {
        if (isUnconfiguredPartialsError(err)) {
          debugLog(
            `[prompts-partials] skipping "${id}" - ${(err as ManagementApiError).message}`
          );
          return null;
        }
        throw err;
      }
    }
  );
  return results.filter((record): record is Record<string, unknown> => record !== null);
}

// Re-fetches just the one prompt a local file already represents - pullSingleFile's "refresh one
// file" path, same as mfaEntity.ts's getMfaRecord.
export async function getPromptPartialsRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  assert(isPromptPartialName(id), `Unknown prompt "${id}"`);
  return fetchPromptPartialsRecord(api, id);
}

// `body` is the whole local record (synthetic id included) - the id is stripped before sending,
// same as mfaEntity.ts's updateMfaRecord.
export async function updatePromptPartialsRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  assert(isPromptPartialName(id), `Unknown prompt "${id}"`);
  const { id: _id, ...screens } = body;
  return {
    id,
    ...(await api.promptPartials.set(id, screens as unknown as PromptPartialsScreens)),
  };
}
