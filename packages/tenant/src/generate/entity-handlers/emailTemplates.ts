import { strict as assert } from "node:assert";
import {
  printStepDone,
  printWarning,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../../bootstrapTenant.js";
import {
  EMAIL_TEMPLATE_DISPLAY_NAMES,
  EMAIL_TEMPLATE_NAMES,
  fetchConfiguredEmailTemplateRecord,
  type EmailTemplateName,
} from "../../emailTemplatesEntity.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// A minimal starting body per template - simpler than Auth0's own styled default, but functional
// rather than blank, with a leading Liquid comment naming this template's own confirmed
// variables so there's something to go on without leaving the docs. Sourced from
// https://auth0.com/docs/customize/email/email-templates/supported-liquid-syntax and
// https://auth0.com/docs/customize/email/email-templates/email-template-descriptions - common
// variables shared by every template (user.email, application.name, organization.*, ...) aren't
// repeated in each comment; see that same "supported-liquid-syntax" page for the full list.
// "mfa_oob_code" and "async_approval" aren't covered by either page at all (confirmed by fetching
// both directly) - their variables below are inferred (mfa_oob_code, from the same {{ code }}
// convention every other *_by_code/oob_code template uses) or sourced from a real community/
// support example (async_approval's CIBA-only {{ binding_message }}), not Auth0's own docs -
// flagged inline below, and worth re-confirming against a real tenant if either ever misbehaves.
export const DEFAULT_BODIES: Record<EmailTemplateName, string> = {
  verify_email: `{% comment %}
  Variables available: {{ url }} - the verification link.
{% endcomment %}
<p>Please verify your email address.</p>
<p><a href="{{ url }}">Verify my email</a></p>
`,
  verify_email_by_code: `{% comment %}
  Variables available: {{ code }} - the verification code.
{% endcomment %}
<p>Your verification code is:</p>
<p><strong>{{ code }}</strong></p>
`,
  auth_email_by_code: `{% comment %}
  Variables available: {{ code }} - the one-time login code, {{ link }} - a clickable login
  link, {{ send }} - which channel the user chose ("link"/"link_ios"/"link_android"/"code"),
  {{ operation }} - "change_email" when this is confirming an email address change instead.
{% endcomment %}
<p>Your one-time login code is:</p>
<p><strong>{{ code }}</strong></p>
<p>Or click the link below to log in.</p>
<p><a href="{{ link }}">Log in</a></p>
`,
  reset_email: `{% comment %}
  Variables available: {{ url }} - the password reset link.
{% endcomment %}
<p>Click the link below to reset your password.</p>
<p><a href="{{ url }}">Reset my password</a></p>
`,
  reset_email_by_code: `{% comment %}
  Variables available: {{ code }} - the password reset code.
{% endcomment %}
<p>Your password reset code is:</p>
<p><strong>{{ code }}</strong></p>
`,
  welcome_email: `{% comment %}
  No template-specific variables - common variables like {{ user.name }}/{{ user.email }}/
  {{ application.name }} are still available (see the docs link above).
{% endcomment %}
<p>Welcome, {{ user.name }}! Your account has been created.</p>
`,
  blocked_account: `{% comment %}
  Variables available: {{ url }} - the account unblock link, {{ user.source_ip }},
  {{ user.city }}, {{ user.country }} - where the blocked login attempt came from.
{% endcomment %}
<p>We blocked a suspicious login attempt from {{ user.city }}, {{ user.country }}
  (IP: {{ user.source_ip }}).</p>
<p><a href="{{ url }}">Unblock my account</a></p>
`,
  stolen_credentials: `{% comment %}
  No template-specific variables - this one is informational only (Auth0 detected the user's
  password has appeared in a known data breach).
{% endcomment %}
<p>We detected that your password has appeared in a known data breach. Please reset your
  password as soon as possible.</p>
`,
  enrollment_email: `{% comment %}
  Variables available: {{ link }} - the MFA enrollment link.
{% endcomment %}
<p>Click the link below to enroll in multi-factor authentication.</p>
<p><a href="{{ link }}">Enroll now</a></p>
`,
  mfa_oob_code: `{% comment %}
  Variables available: {{ code }} - the MFA verification code. (Not independently confirmed in
  Auth0's own docs for this specific template name, but consistent with every other *_by_code
  template's own variable - see this file's own comment above.)
{% endcomment %}
<p>Your multi-factor authentication code is:</p>
<p><strong>{{ code }}</strong></p>
`,
  user_invitation: `{% comment %}
  Variables available: {{ link }} - the invitation link, {{ inviter.name }}, and one
  {{ roles[n].id }}/{{ roles[n].name }}/{{ roles[n].description }} per assigned role
  (e.g. {{ roles[0].name }}).
{% endcomment %}
<p>{{ inviter.name }} has invited you to join.</p>
<p><a href="{{ link }}">Accept invitation</a></p>
`,
  // Legacy alias of "reset_email" - same variable, see that entry above.
  change_password: `{% comment %}
  Legacy alias of "reset_email" - variables available: {{ url }} - the password reset link.
{% endcomment %}
<p>Click the link below to reset your password.</p>
<p><a href="{{ url }}">Reset my password</a></p>
`,
  // Legacy alias of "reset_email_by_code" - same variable, see that entry above.
  password_reset: `{% comment %}
  Legacy alias of "reset_email_by_code" - variables available: {{ code }} - the password reset
  code.
{% endcomment %}
<p>Your password reset code is:</p>
<p><strong>{{ code }}</strong></p>
`,
  async_approval: `{% comment %}
  Variables available: {{ url }} - the approval link, {{ binding_message }} - a short value
  shown to the user to confirm this request matches what they're trying to approve,
  {{ application.name }}. (Sourced from a community/support example, not Auth0's own docs - see
  this file's own comment above - verify against a real tenant before relying on it.)
{% endcomment %}
<p>{{ application.name }} is requesting your approval. Confirm this code matches what you see
  elsewhere: {{ binding_message }}</p>
<p><a href="{{ url }}">Approve this request</a></p>
`,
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
// required text answer instead. Same helper as promptsText.ts's own, not shared since each
// generate handler owns its small helpers today.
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

// Returns [] unconditionally - "email-templates" has no create() on its registry entry (see
// entityRegistry.ts's own comment), so there's never anything for import to do with it; pushing
// the generated file is what actually creates it on the tenant.
export async function handleEmailTemplate({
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
  const entity = findEntityDefinition("email-templates");
  if (!entity)
    throw new Error('"email-templates" isn\'t registered in entityRegistry.ts');

  const name = await prompts.select(
    "Select an email template:",
    EMAIL_TEMPLATE_NAMES.map((name) => ({
      label: `${EMAIL_TEMPLATE_DISPLAY_NAMES[name]} (${name})`,
      value: name,
    }))
  );

  const existing = await readExistingRecord(tenantDir, entity, name);

  // Only a brand-new local record needs the live check below - one that's already local has
  // already been seen (a real pull, or an earlier generate run), so overwriting its subject here
  // introduces no new risk. A PUT replaces the whole template, so generating a blank scaffold for
  // a name the tenant already has real content for would silently wipe that content out on the
  // next push.
  if (!existing) {
    const { api } = await bootstrapTenant(tenantsRoot, prompts, tenantName);
    const configured = await fetchConfiguredEmailTemplateRecord(api, name);
    assert(
      !configured,
      `"${name}" is already configured on the tenant - generating a blank scaffold here would ` +
        `wipe it out on the next push. Pull the real content instead: ` +
        `\`pull --file tenants/${tenantName}/email-templates/${name}/metadata.json\`.`
    );
  }

  const subject = await requireText(prompts, "Email subject", "A subject is required.");

  const record = {
    ...existing,
    template: name,
    subject,
    from: (existing?.from as string | undefined) ?? "",
    body: (existing?.body as string | undefined) ?? DEFAULT_BODIES[name],
    syntax: "liquid",
    enabled: existing?.enabled ?? true,
  };

  const filePath = await writeEntityRecord(tenantDir, entity, record, name);
  printStepDone(`${existing ? "Updated" : "Created"}: ${filePath}`);
  return [];
}
