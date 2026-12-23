import { strict as assert } from "node:assert";
import { ManagementApiError, debugLog } from "auth0vant/packages/core/src/index.js";
import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type {
  CreateEmailTemplateParams,
  UpdateEmailTemplateParams,
} from "auth0vant/packages/core/src/management-api/email-templates/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// `/email-templates/{templateName}` only supports this fixed set of names - confirmed against
// tools/openapi/reference/emailTemplates.md's own EmailTemplateNameEnum (see this file's own test,
// which asserts this list against that committed reference file directly, never the gitignored
// .cache/ - see .claude/rules/openapi-entity-sync.md). There's no "list email templates" endpoint,
// so this is synthesized the same way promptPartialsEntity.ts's own PROMPT_PARTIAL_NAMES is.
export const EMAIL_TEMPLATE_NAMES = [
  "verify_email",
  "verify_email_by_code",
  "auth_email_by_code",
  "reset_email",
  "reset_email_by_code",
  "welcome_email",
  "blocked_account",
  "stolen_credentials",
  "enrollment_email",
  "mfa_oob_code",
  "user_invitation",
  "change_password",
  "password_reset",
  "async_approval",
] as const;

export type EmailTemplateName = (typeof EMAIL_TEMPLATE_NAMES)[number];

function isEmailTemplateName(id: string): id is EmailTemplateName {
  return (EMAIL_TEMPLATE_NAMES as readonly string[]).includes(id);
}

// A human-friendly label for each machine name - "welcome_email" alone means nothing to someone
// picking a template to generate. The first 10 are Auth0's own display names, already vendored in
// this repo via @auth0/auth0-checkmate/analyzer/lib/constants.js's EMAIL_TEMPLATES_NAMES (used by
// this entity's own validate handler, see validate/entity-handlers/emailTemplates/shared.ts) -
// reused here rather than re-typed, so the two stay consistent. checkmate's own list is missing the
// 4 newer names (the same staleness gap noted in this project's earlier research into that
// package), so those are filled in by hand, confirmed against Auth0's docs
// (https://auth0.com/docs/customize/email/email-templates) and community posts rather than
// guessed: "auth_email_by_code" is what Auth0 calls "Authentication Email (Code)" - sent on
// subsequent logins once a user's already verified, as opposed to "verify_email_by_code"'s first-
// time verification; "async_approval" is the CIBA/async-MFA "Asynchronous Approval" notification;
// "change_password"/"password_reset" are explicitly legacy aliases for "reset_email"/
// "reset_email_by_code" (confirmed via Auth0 support's own wording - the Dashboard still shows
// "Change Password" for what the API calls reset_email, and the legacy names are for pre-existing
// tenants only), labeled "Legacy" here so they read distinctly from their modern equivalents.
export const EMAIL_TEMPLATE_DISPLAY_NAMES: Record<EmailTemplateName, string> = {
  verify_email: "Verification Email (Link)",
  verify_email_by_code: "Verification Email (Code)",
  auth_email_by_code: "Authentication Email (Code)",
  reset_email: "Change Password (Link)",
  reset_email_by_code: "Change Password (Code)",
  welcome_email: "Welcome Email",
  blocked_account: "Blocked Account Email",
  stolen_credentials: "Password Breach Alert",
  enrollment_email: "Enroll in Multifactor Authentication",
  mfa_oob_code: "Verification Code for Email MFA",
  user_invitation: "User Invitation",
  change_password: "Change Password (Link, Legacy)",
  password_reset: "Change Password (Code, Legacy)",
  async_approval: "Asynchronous Approval",
};

// A template that's never been configured 404s on GET - a real, expected state, not an error, same
// as prompts-partials' own 404 handling. "async_approval" additionally 403s instead when the
// tenant doesn't have the async approval feature enabled at all - confirmed against
// auth0-deploy-cli's own EmailTemplatesHandler, which special-cases exactly this one name/status
// combination - treated the same way here, as "not configured," rather than a real error.
function isUnconfiguredTemplateError(err: unknown, id: EmailTemplateName): boolean {
  if (!(err instanceof ManagementApiError)) return false;
  if (err.status === 404) return true;
  return err.status === 403 && id === "async_approval";
}

// Tags the known name back onto the response - defensive, since GetEmailTemplateResponseContent's
// own `template` field is typed optional even though the API always returns it for a configured
// template, same reasoning as promptPartialsEntity.ts's own synthetic id tagging.
async function fetchEmailTemplateRecord(
  api: Auth0ManagementApiClient,
  id: EmailTemplateName
): Promise<Record<string, unknown>> {
  return { template: id, ...(await api.emailTemplates.get(id)) };
}

// One record per template name that's actually configured - what pullEntity.ts's bulk pull calls
// for the "email-templates" entity. These are independent GET calls with no relationship to each
// other, but bounded to DEFAULT_CONCURRENCY_LIMIT at a time rather than all at once - see
// concurrency.ts's own comment on why an unbounded burst is worse than it sounds.
export async function listEmailTemplateRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const results = await mapWithConcurrency(
    EMAIL_TEMPLATE_NAMES,
    DEFAULT_CONCURRENCY_LIMIT,
    async (id) => {
      try {
        return await fetchEmailTemplateRecord(api, id);
      } catch (err) {
        if (isUnconfiguredTemplateError(err, id)) {
          debugLog(
            `[email-templates] skipping "${id}" - ${(err as ManagementApiError).message}`
          );
          return null;
        }
        throw err;
      }
    }
  );
  return results.filter((record): record is Record<string, unknown> => record !== null);
}

// Used by generate's own "don't overwrite what's already configured on the tenant" guard (see
// generate/entity-handlers/emailTemplates.ts) - returns null for "not configured" (the same 404/
// async_approval-403 signal listEmailTemplateRecords skips), rather than treating every error that
// way the way a bare try/catch around get() would.
export async function fetchConfiguredEmailTemplateRecord(
  api: Auth0ManagementApiClient,
  id: EmailTemplateName
): Promise<Record<string, unknown> | null> {
  try {
    return await fetchEmailTemplateRecord(api, id);
  } catch (err) {
    if (isUnconfiguredTemplateError(err, id)) return null;
    throw err;
  }
}

// Re-fetches just the one template a local file already represents - pullSingleFile's "refresh one
// file" path, same as promptPartialsEntity.ts's getPromptPartialsRecord.
export async function getEmailTemplateRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  assert(isEmailTemplateName(id), `Unknown email template "${id}"`);
  return fetchEmailTemplateRecord(api, id);
}

// Unlike prompts-partials, email templates have a real POST create endpoint alongside PUT - but
// pushEntity.ts's isExistingRecord always sees this entity's identifierField ("template") already
// present on any local file (every record, pulled or generated, carries its own fixed name), so a
// regular push always reaches this function, never entity.create directly, even for a template
// that's never been configured on the tenant yet. This mirrors auth0-deploy-cli's own
// EmailTemplatesHandler.updateOrCreate: try the update first, and only fall back to create() on a
// 404 (the template doesn't exist yet) - not independently verified against a live tenant this
// session, revisit if that fallback ever turns out to be wrong in practice.
export async function updateEmailTemplateRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  assert(isEmailTemplateName(id), `Unknown email template "${id}"`);
  const { template: _template, ...rest } = body;
  try {
    // `rest` is whatever the local file's own fields are - trusted to match the API's own shape,
    // same reasoning as every other entity's update()/create() cast in entityRegistry.ts.
    return await api.emailTemplates.update(id, rest as UpdateEmailTemplateParams);
  } catch (err) {
    if (!(err instanceof ManagementApiError) || err.status !== 404) throw err;
    return api.emailTemplates.create({
      template: id,
      ...rest,
    } as CreateEmailTemplateParams);
  }
}
