import { strict as assert } from "node:assert";
import { ManagementApiError, debugLog } from "auth0vant/packages/core/src/index.js";
import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type { PromptCustomTextByScreen } from "auth0vant/packages/core/src/management-api/prompts-custom-text/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// `/prompts/{prompt}/custom-text/{language}` accepts any of these prompt names - the OpenAPI
// schema's own `PromptGroupNameEnum`, copied verbatim from `tools/openapi/reference/prompts.md`'s
// "Enums" section (see "013 Add prompts custom text.md" for why this list is hardcoded rather
// than read from that file at runtime). Unlike prompts-partials's own PROMPT_PARTIAL_NAMES, custom
// text applies to every prompt, not just the partial-eligible ones.
//
// To check this is still current: run `npm run openapi:update`, then `git diff
// tools/openapi/reference/prompts.md` - a changed `PromptGroupNameEnum` line means Auth0 added or
// removed a prompt and this list (and the test asserting it matches) needs updating too.
export const PROMPT_NAMES = [
  "login",
  "login-id",
  "login-password",
  "login-passwordless",
  "login-email-verification",
  "signup",
  "signup-id",
  "signup-password",
  "phone-identifier-enrollment",
  "phone-identifier-challenge",
  "email-identifier-challenge",
  "reset-password",
  "custom-form",
  "consent",
  "customized-consent",
  "logout",
  "mfa-push",
  "mfa-otp",
  "mfa-voice",
  "mfa-phone",
  "mfa-webauthn",
  "mfa-sms",
  "mfa-email",
  "mfa-recovery-code",
  "mfa",
  "status",
  "device-flow",
  "email-verification",
  "email-otp-challenge",
  "organizations",
  "invitation",
  "common",
  "passkeys",
  "captcha",
  "brute-force-protection",
  "async-approval-flow",
  "confirmation",
] as const;

type PromptName = (typeof PROMPT_NAMES)[number];

// A record's id is "<prompt>-<language>" (see entityRegistry.ts's fileName for this entity) -
// both halves can themselves contain hyphens (prompt names like "brute-force-protection",
// language tags like "pt-BR"), so splitting the id back apart means finding which known prompt
// name it starts with, not just the first/last hyphen. Several prompt names are themselves
// prefixes of others ("login" vs. "login-id"), so the longest matching name is the right one -
// the shorter one would otherwise swallow part of the language into the prompt half.
export function parsePromptsTextId(id: string): { prompt: PromptName; language: string } {
  const matches = PROMPT_NAMES.filter((name) => id.startsWith(`${name}-`));
  assert(
    matches.length > 0,
    `Unrecognized prompts-text id "${id}" - no known prompt name.`
  );

  const prompt = matches.reduce((longest, name) =>
    name.length > longest.length ? name : longest
  );
  const language = id.slice(prompt.length + 1);
  assert(language, `Unrecognized prompts-text id "${id}" - missing a language.`);

  return { prompt, language };
}

// A prompt/language pair that's never had custom text configured 404s on GET - a real, expected
// state, not an error, same as prompts-partials' own 404 handling.
function isUnconfiguredCustomTextError(err: unknown): boolean {
  return err instanceof ManagementApiError && err.status === 404;
}

// A pair with nothing configured can also answer 200 with an empty body (confirmed by
// auth0-deploy-cli's own handler, which runs every get() response through lodash's isEmpty() for
// exactly this reason) - same dual handling as prompts-partials. `record` is already
// `{ id, ...screens }` at this point, so "empty" is just "nothing beyond id".
function isUnconfiguredCustomTextRecord(record: Record<string, unknown>): boolean {
  return Object.keys(record).length <= 1;
}

async function fetchPromptCustomTextRecord(
  api: Auth0ManagementApiClient,
  prompt: PromptName,
  language: string
): Promise<Record<string, unknown>> {
  return {
    id: `${prompt}-${language}`,
    ...(await api.promptsCustomText.get(prompt, language)),
  };
}

// Custom text has no "list" endpoint of its own, and unlike prompts-partials's fixed 10-prompt
// set, the language half isn't a fixed enum either - it's the tenant's own configured locales.
// Read via the settings entity's own get() rather than a new API call (see "013 Add prompts
// custom text.md") - a tenant with no locales configured yet has nothing to enumerate.
async function resolveEnabledLocales(api: Auth0ManagementApiClient): Promise<string[]> {
  const settings = await api.settings.get();
  const locales = settings.enabled_locales;
  // settings.get() returns a generic Record<string, unknown> - enabled_locales isn't modeled as
  // its own typed field anywhere in packages/core, so this is read dynamically off the raw
  // response rather than through a named type.
  return Array.isArray(locales) ? (locales as string[]) : [];
}

// Fetches one (prompt, language) pair's record, or null if nothing's configured for it (a 404, or
// a 200 with an empty body) - shared by listPromptsTextRecords' fan-out below and generate's own
// safety check (promptsText.ts) before writing a blank local scaffold: generating one for a pair
// that already has real content would silently wipe it out on the next push (custom text's PUT
// replaces the whole prompt/language, it doesn't merge), so generate needs this same "is there
// already something here?" answer before it writes anything.
export async function fetchConfiguredPromptsTextRecord(
  api: Auth0ManagementApiClient,
  prompt: PromptName,
  language: string
): Promise<Record<string, unknown> | null> {
  try {
    const record = await fetchPromptCustomTextRecord(api, prompt, language);
    if (isUnconfiguredCustomTextRecord(record)) {
      debugLog(`[prompts-text] "${prompt}-${language}" - nothing configured`);
      return null;
    }
    return record;
  } catch (err) {
    if (isUnconfiguredCustomTextError(err)) {
      debugLog(
        `[prompts-text] "${prompt}-${language}" - ${(err as ManagementApiError).message}`
      );
      return null;
    }
    throw err;
  }
}

// One record per (prompt, language) pair that actually has custom text configured - what
// pullEntity.ts's bulk pull calls for the "prompts-text" entity. Same "synthesize list from
// independent gets" pattern as mfaEntity.ts/promptPartialsEntity.ts, just two-dimensional (every
// prompt x every enabled locale) instead of one - which can add up to well over a hundred pairs on
// a tenant with several locales enabled, so this is bounded to DEFAULT_CONCURRENCY_LIMIT at a time
// rather than firing every pair at once (see concurrency.ts's own comment on why an unbounded
// burst is worse than it sounds - this is the single largest fan-out in this project, confirmed
// against a real tenant 2026-12-17 to need the same bound every smaller one just got).
export async function listPromptsTextRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const languages = await resolveEnabledLocales(api);
  const pairs = PROMPT_NAMES.flatMap((prompt) =>
    languages.map((language) => ({ prompt, language }))
  );

  const results = await mapWithConcurrency(
    pairs,
    DEFAULT_CONCURRENCY_LIMIT,
    ({ prompt, language }) => fetchConfiguredPromptsTextRecord(api, prompt, language)
  );
  return results.filter((record): record is Record<string, unknown> => record !== null);
}

// Re-fetches just the one pair a local file already represents - pullSingleFile's "refresh one
// file" path, same as mfaEntity.ts's getMfaRecord/promptPartialsEntity.ts's getPromptPartialsRecord.
export async function getPromptsTextRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  const { prompt, language } = parsePromptsTextId(id);
  return fetchPromptCustomTextRecord(api, prompt, language);
}

// `body` is the whole local record (synthetic id included) - the id is stripped before sending,
// same as mfaEntity.ts's updateMfaRecord/promptPartialsEntity.ts's updatePromptPartialsRecord.
export async function updatePromptsTextRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const { prompt, language } = parsePromptsTextId(id);
  const { id: _id, ...screens } = body;
  return {
    id,
    ...(await api.promptsCustomText.set(
      prompt,
      language,
      // The Management API itself validates each screen's text keys - not re-checked here, same
      // as promptPartialsEntity.ts's own update.
      screens as unknown as PromptCustomTextByScreen
    )),
  };
}
