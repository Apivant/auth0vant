import { strict as assert } from "node:assert";
import {
  printStepDone,
  printWarning,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../../bootstrapTenant.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import {
  PROMPT_NAMES,
  fetchConfiguredPromptsTextRecord,
} from "../../promptsTextEntity.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// Custom text has no "list the valid screens" endpoint of its own - this is actually
// `ScreenGroupNameEnum`, the `screen` parameter's enum from the *rendering* endpoints
// (`/prompts/{prompt}/screen/{screen}/rendering`, see `tools/openapi/reference/prompts.md`'s
// "Enums" section), reused here since Auth0 uses one consistent screen-naming vocabulary across
// both features - confirmed against the real responses this project's own prompts-partials
// screens (a subset of these) and custom text's own nested `{ <screen>: {...} }` response keys
// both use. The full, unfiltered set - see SCREENS_BY_PROMPT below for the per-prompt subset
// actually offered in the picker; this is only the fallback when a prompt isn't in that mapping.
//
// To check this is still current: run `npm run openapi:update`, then `git diff
// tools/openapi/reference/prompts.md` - a changed `ScreenGroupNameEnum` line means Auth0 added or
// removed a screen and this list (and the test asserting it matches) needs updating too.
export const SCREEN_NAMES = [
  "login",
  "login-id",
  "login-password",
  "login-passwordless-email-code",
  "login-passwordless-email-link",
  "login-passwordless-sms-otp",
  "login-email-verification",
  "signup",
  "signup-id",
  "signup-password",
  "phone-identifier-enrollment",
  "phone-identifier-challenge",
  "email-identifier-challenge",
  "reset-password-request",
  "reset-password-email",
  "reset-password",
  "reset-password-success",
  "reset-password-error",
  "reset-password-mfa-email-challenge",
  "reset-password-mfa-otp-challenge",
  "reset-password-mfa-phone-challenge",
  "reset-password-mfa-push-challenge-push",
  "reset-password-mfa-recovery-code-challenge",
  "reset-password-mfa-sms-challenge",
  "reset-password-mfa-voice-challenge",
  "reset-password-mfa-webauthn-platform-challenge",
  "reset-password-mfa-webauthn-roaming-challenge",
  "custom-form",
  "consent",
  "consent-tenant-scopes",
  "pending-consent",
  "customized-consent",
  "logout",
  "logout-complete",
  "logout-aborted",
  "mfa-push-welcome",
  "mfa-push-enrollment-qr",
  "mfa-push-enrollment-code",
  "mfa-push-success",
  "mfa-push-challenge-push",
  "mfa-push-list",
  "mfa-otp-enrollment-qr",
  "mfa-otp-enrollment-code",
  "mfa-otp-challenge",
  "mfa-voice-enrollment",
  "mfa-voice-challenge",
  "mfa-phone-challenge",
  "mfa-phone-enrollment",
  "mfa-webauthn-platform-enrollment",
  "mfa-webauthn-roaming-enrollment",
  "mfa-webauthn-platform-challenge",
  "mfa-webauthn-roaming-challenge",
  "mfa-webauthn-change-key-nickname",
  "mfa-webauthn-enrollment-success",
  "mfa-webauthn-error",
  "mfa-webauthn-not-available-error",
  "mfa-country-codes",
  "mfa-sms-enrollment",
  "mfa-sms-challenge",
  "mfa-sms-list",
  "mfa-email-challenge",
  "mfa-email-list",
  "mfa-recovery-code-enrollment",
  "mfa-recovery-code-challenge-new-code",
  "mfa-recovery-code-challenge",
  "mfa-detect-browser-capabilities",
  "mfa-enroll-result",
  "mfa-login-options",
  "mfa-begin-enroll-options",
  "status",
  "device-code-activation",
  "device-code-activation-allowed",
  "device-code-activation-denied",
  "device-code-confirmation",
  "email-verification-result",
  "email-otp-challenge",
  "organization-selection",
  "organization-picker",
  "pre-login-organization-picker",
  "accept-invitation",
  "redeem-ticket",
  "passkey-enrollment",
  "passkey-enrollment-local",
  "interstitial-captcha",
  "brute-force-protection-unblock",
  "brute-force-protection-unblock-success",
  "brute-force-protection-unblock-failure",
  "async-approval-error",
  "async-approval-accepted",
  "async-approval-denied",
  "confirmation",
  "async-approval-wrong-user",
] as const;

// Which of SCREEN_NAMES actually belong to each prompt - the one mapping no official Auth0 source
// exposes (confirmed: not in the OpenAPI schema, not in auth0-deploy-cli's own validation, which
// just applies every screen type under every prompt type with no real subset). Sourced by hand
// from the hosted Universal Login app's own language bundle
// (`https://cdn.auth0.com/ulp/react-components/<version>/languages/prompts.json`, fetched at
// version 1.227.4) - an undocumented, unversioned-by-contract internal asset of that app, not a
// published API, so this is a point-in-time snapshot with no automated way to detect a newer one.
// See `agents/skills/update-prompt-screens-mapping.md` for how to re-check it.
//
// Not exhaustive: `customized-consent` (a valid prompt in PROMPT_NAMES) has no entry here at all,
// and `async-approval-flow`'s own list is missing `async-approval-wrong-user` (a valid screen in
// SCREEN_NAMES) - both gaps in the source snapshot itself, not a parsing bug. A prompt missing
// here falls back to the full SCREEN_NAMES list below rather than offering nothing.
const SCREENS_BY_PROMPT: Partial<Record<string, readonly string[]>> = {
  "login": ["login"],
  "login-id": ["login-id"],
  "login-password": ["login-password"],
  "login-passwordless": [
    "login-passwordless-email-code",
    "login-passwordless-email-link",
    "login-passwordless-sms-otp",
  ],
  "login-email-verification": ["login-email-verification"],
  "signup": ["signup"],
  "signup-id": ["signup-id"],
  "signup-password": ["signup-password"],
  "phone-identifier-enrollment": ["phone-identifier-enrollment"],
  "phone-identifier-challenge": ["phone-identifier-challenge"],
  "email-identifier-challenge": ["email-identifier-challenge"],
  "reset-password": [
    "reset-password-request",
    "reset-password-email",
    "reset-password",
    "reset-password-success",
    "reset-password-error",
    "reset-password-mfa-email-challenge",
    "reset-password-mfa-otp-challenge",
    "reset-password-mfa-phone-challenge",
    "reset-password-mfa-push-challenge-push",
    "reset-password-mfa-recovery-code-challenge",
    "reset-password-mfa-sms-challenge",
    "reset-password-mfa-voice-challenge",
    "reset-password-mfa-webauthn-platform-challenge",
    "reset-password-mfa-webauthn-roaming-challenge",
  ],
  "custom-form": ["custom-form"],
  "consent": ["consent", "consent-tenant-scopes", "pending-consent"],
  "logout": ["logout", "logout-complete", "logout-aborted"],
  "mfa-push": [
    "mfa-push-welcome",
    "mfa-push-enrollment-qr",
    "mfa-push-enrollment-code",
    "mfa-push-success",
    "mfa-push-challenge-push",
    "mfa-push-list",
  ],
  "mfa-otp": ["mfa-otp-enrollment-qr", "mfa-otp-enrollment-code", "mfa-otp-challenge"],
  "mfa-voice": ["mfa-voice-enrollment", "mfa-voice-challenge"],
  "mfa-phone": ["mfa-phone-challenge", "mfa-phone-enrollment"],
  "mfa-webauthn": [
    "mfa-webauthn-platform-enrollment",
    "mfa-webauthn-roaming-enrollment",
    "mfa-webauthn-platform-challenge",
    "mfa-webauthn-roaming-challenge",
    "mfa-webauthn-change-key-nickname",
    "mfa-webauthn-enrollment-success",
    "mfa-webauthn-error",
    "mfa-webauthn-not-available-error",
  ],
  "mfa-sms": [
    "mfa-country-codes",
    "mfa-sms-enrollment",
    "mfa-sms-challenge",
    "mfa-sms-list",
  ],
  "mfa-email": ["mfa-email-challenge", "mfa-email-list"],
  "mfa-recovery-code": [
    "mfa-recovery-code-enrollment",
    "mfa-recovery-code-challenge-new-code",
    "mfa-recovery-code-challenge",
  ],
  "mfa": [
    "mfa-detect-browser-capabilities",
    "mfa-enroll-result",
    "mfa-login-options",
    "mfa-begin-enroll-options",
  ],
  "status": ["status"],
  "device-flow": [
    "device-code-activation",
    "device-code-activation-allowed",
    "device-code-activation-denied",
    "device-code-confirmation",
  ],
  "email-verification": ["email-verification-result"],
  "email-otp-challenge": ["email-otp-challenge"],
  "organizations": [
    "organization-selection",
    "organization-picker",
    "pre-login-organization-picker",
  ],
  "invitation": ["accept-invitation"],
  "common": ["redeem-ticket"],
  "passkeys": ["passkey-enrollment", "passkey-enrollment-local"],
  "captcha": ["interstitial-captcha"],
  "brute-force-protection": [
    "brute-force-protection-unblock",
    "brute-force-protection-unblock-success",
    "brute-force-protection-unblock-failure",
  ],
  "async-approval-flow": [
    "async-approval-error",
    "async-approval-accepted",
    "async-approval-denied",
  ],
  "confirmation": ["confirmation"],
};

async function readExistingRecord(
  tenantDir: string,
  entity: EntityDefinition,
  id: string
): Promise<Record<string, unknown> | undefined> {
  try {
    return await readEntityRecord(tenantDir, entity, id);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

// Re-prompts on a blank answer instead of aborting the whole command - same "keep asking until
// it's valid" shape prompts.select already has built in for an invalid selection, just for a
// required text answer instead.
async function requireText(
  prompts: PromptSession,
  label: string,
  message: string
): Promise<string> {
  for (;;) {
    const value = await prompts.text(label);
    if (value) return value;
    printWarning(message);
  }
}

// Returns [] unconditionally - "prompts-text" has no create() (it's a merge-into-an-existing-
// record operation, not a new standalone record), so there's never anything for import to do
// with it.
export async function handlePromptsText({
  tenantsRoot,
  tenantName,
  tenantDir,
  prompts,
}: {
  tenantsRoot: string;
  tenantName: string;
  tenantDir: string;
  prompts: PromptSession;
}): Promise<CreatedRecord[]> {
  const entity = findEntityDefinition("prompts-text");
  if (!entity) throw new Error('"prompts-text" isn\'t registered in entityRegistry.ts');

  const prompt = await prompts.select(
    "Select a prompt:",
    PROMPT_NAMES.map((name) => ({ label: name, value: name }))
  );
  const language = await prompts.text("Language code (e.g. en)", "en");

  const id = `${prompt}-${language}`;
  const existing = await readExistingRecord(tenantDir, entity, id);

  // Only a brand-new local record needs the live check below - one that's already local has
  // already been seen (a real pull, or an earlier generate run), so adding one more placeholder
  // key to it introduces no new risk. custom text's PUT replaces the whole prompt/language rather
  // than merging, so generating a blank scaffold for a pair the tenant already has real content
  // for would silently wipe that content out on the next push.
  if (!existing) {
    const { api } = await bootstrapTenant(tenantsRoot, prompts, tenantName);
    const configured = await fetchConfiguredPromptsTextRecord(api, prompt, language);
    assert(
      !configured,
      `"${prompt}" already has custom text configured for "${language}" on the tenant - ` +
        `generating a blank scaffold here would wipe it out on the next push. Pull the real ` +
        `content instead: \`pull --file tenants/${tenantName}/prompts-text/${id}.json\`.`
    );
  }

  const screen = await prompts.select(
    "Select a screen:",
    (SCREENS_BY_PROMPT[prompt] ?? SCREEN_NAMES).map((name) => ({
      label: name,
      value: name,
    }))
  );
  const key = await requireText(
    prompts,
    "Text key (e.g. title)",
    "A text key is required."
  );

  const record = existing ?? { id };
  const screenRecord: Record<string, string> = {
    ...((record[screen] as Record<string, string> | undefined) ?? {}),
  };

  if (screenRecord[key] !== undefined) {
    const overwrite = await prompts.confirm(
      `"${screen}.${key}" already has content - overwrite with a blank placeholder?`
    );
    if (!overwrite) return [];
  }
  screenRecord[key] = "";

  const filePath = await writeEntityRecord(
    tenantDir,
    entity,
    { ...record, [screen]: screenRecord },
    id
  );
  printStepDone(`${existing ? "Updated" : "Created"}: ${filePath}`);
  return [];
}
