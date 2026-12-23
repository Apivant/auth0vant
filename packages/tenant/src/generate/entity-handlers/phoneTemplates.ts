import { strict as assert } from "node:assert";
import type { Management } from "auth0";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../../bootstrapTenant.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// The SDK's own type (types only - see management-api/AGENTS.md's "only for its TypeScript
// types" rule). Unlike EMAIL_TEMPLATE_NAMES, "type" is a request-body field here, not a path
// param - tools/openapi/reference/branding.md's own generated "Enums" section doesn't capture it
// (confirmed), so there's no committed reference file to test this list against the way
// EMAIL_TEMPLATE_NAMES' own test does. TEMPLATE_INFO below is typed as
// Record<NotificationType, ...>, so TS already refuses to compile if a value is ever missing -
// NOTIFICATION_TYPES is derived from its keys rather than kept as a second, separately-maintained
// list.
type NotificationType = Management.PhoneTemplateNotificationTypeEnum;

interface TemplateInfo {
  displayName: string;
  // Confirmed via https://auth0.com/docs/customize/phone-messages/customize-phone-templates and
  // https://auth0.com/docs/customize/customize-sms-or-voice-messages: {{ code }} is the
  // enrollment/verification/password-change code for otp_verify/otp_enroll/change_password.
  // "password_breach" isn't documented on either page at all (a newer type, same gap as
  // email-templates' own mfa_oob_code/async_approval) - treated as informational-only, same as
  // blocked_account, rather than guessing at a variable.
  body: { text: string; voice?: string };
}

const TEMPLATE_INFO: Record<NotificationType, TemplateInfo> = {
  otp_verify: {
    displayName: "OTP Verification",
    body: {
      text: "Your verification code is {{ code }}.",
      voice: "Your verification code is {{ code }}.",
    },
  },
  otp_enroll: {
    displayName: "OTP Enrollment",
    body: {
      text: "Your enrollment code is {{ code }}.",
      voice: "Your enrollment code is {{ code }}.",
    },
  },
  change_password: {
    displayName: "Change Password",
    body: {
      text: "Your password change code is {{ code }}.",
      voice: "Your password change code is {{ code }}.",
    },
  },
  blocked_account: {
    displayName: "Blocked Account",
    body: {
      text: "We blocked your account due to suspicious activity. Contact support if this wasn't you.",
    },
  },
  password_breach: {
    displayName: "Password Breach Alert",
    body: {
      text: "We detected that your password has appeared in a known data breach. Please reset your password.",
    },
  },
};

const NOTIFICATION_TYPES = Object.keys(TEMPLATE_INFO) as NotificationType[];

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

// Reports a genuinely new record (no "id" yet) so offerToImportCreated can offer to import it -
// unlike email-templates/email-provider, this entity has a real entity.create (a brand-new record
// here is a normal collection record, same as clients/resource-servers), so there's something for
// import to actually do with what this writes.
export async function handlePhoneTemplate({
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
  const entity = findEntityDefinition("phone-templates");
  if (!entity)
    throw new Error('"phone-templates" isn\'t registered in entityRegistry.ts');

  const type = await prompts.select(
    "Select a phone template:",
    NOTIFICATION_TYPES.map((type) => ({
      label: `${TEMPLATE_INFO[type].displayName} (${type})`,
      value: type,
    }))
  );

  const existing = await readExistingRecord(tenantDir, entity, type);

  // Only a brand-new local record needs the live check below - one that's already local has
  // already been seen (a real pull, or an earlier generate run), so regenerating it here
  // introduces no new risk. Auth0 only allows one template per type per tenant in practice (see
  // this entity's own README), so scaffolding a second one for a type the tenant already has
  // would either 409 on push or (worse) silently diverge from what's actually configured.
  if (!existing) {
    const { api } = await bootstrapTenant(tenantsRoot, prompts, tenantName);
    const templates = await api.phoneTemplates.list();
    const configured = templates.some((template) => template.type === type);
    assert(
      !configured,
      `A "${type}" phone template is already configured on the tenant - generating a new one ` +
        `here would conflict with it on the next push. Pull the real content instead: ` +
        `\`pull --file tenants/${tenantName}/phone-templates/${type}.json\`.`
    );
  }

  const existingContent = existing?.content as Record<string, unknown> | undefined;
  const from = await prompts.text(
    'Default "from" phone number (optional)',
    existingContent?.from as string | undefined
  );

  const record = {
    ...existing,
    type,
    disabled: existing?.disabled ?? false,
    content: {
      syntax: "liquid",
      ...(from ? { from } : {}),
      body: existingContent?.body ?? TEMPLATE_INFO[type].body,
    },
  };

  const filePath = await writeEntityRecord(tenantDir, entity, record, type);
  printStepDone(`${existing ? "Updated" : "Created"}: ${filePath}`);
  // Unlike email-templates/email-provider, this entity DOES support entity.create - a brand-new
  // record genuinely has no "id" yet, same as any other real collection - but only report it as
  // created when it's actually new; regenerating an existing local file in place is an update,
  // not something for offerToImportCreated to offer importing.
  return existing ? [] : [{ entity, baseFileName: type }];
}
