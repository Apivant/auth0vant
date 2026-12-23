import { strict as assert } from "node:assert";
import type { Management } from "auth0";
import {
  printStepDone,
  printWarning,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../../bootstrapTenant.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { checkPlaceholderEnvValues } from "../../importPreflight.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// The SDK's own type (types only - see management-api/AGENTS.md's "only for its TypeScript
// types" rule). CREDENTIAL_FIELDS below is typed as Record<ProviderName, ...>, so TS already
// refuses to compile if a name is ever missing - PROVIDER_NAMES is derived from its keys rather
// than kept as a second, separately-maintained list, same approach as emailProvider.ts's own
// PROVIDER_NAMES.
type ProviderName = Management.PhoneProviderNameEnum;

interface CredentialField {
  key: string;
  label: string;
}

// Confirmed against the installed SDK's own TwilioProviderCredentials/CustomProviderCredentials -
// "custom" is Action-backed and takes no credentials at all (an empty interface).
const CREDENTIAL_FIELDS: Record<ProviderName, CredentialField[]> = {
  twilio: [{ key: "auth_token", label: "Auth token" }],
  custom: [],
};

const PROVIDER_NAMES = Object.keys(CREDENTIAL_FIELDS) as ProviderName[];

// A placeholder already looks like "##NAME##" - same pattern/reasoning as emailProvider.ts's own
// PLACEHOLDER_SHAPE (keywordPlaceholders.ts only exports a global-flagged regex, stateful between
// calls, wrong for a plain one-off test like this).
const PLACEHOLDER_SHAPE = /^##[A-Za-z0-9_]+##$/;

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

// Re-prompts on a blank answer instead of aborting the whole command, same "keep asking until
// it's valid" shape prompts.select already has built in for an invalid selection - this version
// also takes a default (an existing value to keep on a regenerate), unlike emailTemplates.ts's own
// requireText.
async function requireText(
  prompts: PromptSession,
  label: string,
  defaultValue: string | undefined,
  message: string
): Promise<string> {
  for (;;) {
    const value = await prompts.text(label, defaultValue);
    if (value) return value;
    printWarning(message);
  }
}

// Always a ##NAME## placeholder for a credential field, never typed in directly - same reasoning
// (and the same "keep an existing placeholder as-is on regenerate" behavior) as
// emailProvider.ts's own promptCredentialField, just without that one's "non-secret sibling
// field" case, since every credential field here is a real secret (confirmed via
// CREDENTIAL_FIELDS' own sourcing comment above).
async function promptCredentialField(
  prompts: PromptSession,
  field: CredentialField,
  existingValue: string | undefined
): Promise<string> {
  if (existingValue && PLACEHOLDER_SHAPE.test(existingValue)) return existingValue;

  const defaultName = `PHONE_PROVIDER_${field.key.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
  const nameInput = await prompts.text(
    `Env var name for "${field.label}" (default: ${defaultName})`
  );
  return `##${nameInput || defaultName}##`;
}

// No multi-select prompt exists (see core/src/prompts.ts) - "text"/"voice" is a small enough set
// to ask about one at a time rather than parsing free text.
async function promptDeliveryMethods(prompts: PromptSession): Promise<string[]> {
  for (;;) {
    const methods: string[] = [];
    if (await prompts.confirm("Enable text (SMS) delivery?")) methods.push("text");
    if (await prompts.confirm("Enable voice delivery?")) methods.push("voice");
    if (methods.length > 0) return methods;
    printWarning("At least one delivery method (text or voice) is required.");
  }
}

// Returns [] unconditionally - "phone-provider" has no create() on its registry entry (see
// entityRegistry.ts's own comment), so there's never anything for import to do with it; pushing
// the generated file is what actually creates it on the tenant.
export async function handlePhoneProvider({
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
  const entity = findEntityDefinition("phone-provider");
  if (!entity) throw new Error('"phone-provider" isn\'t registered in entityRegistry.ts');

  const existing = await readExistingRecord(tenantDir, entity, "provider");

  // Only a brand-new local record needs the live check below - one that's already local has
  // already been seen (a real pull, or an earlier generate run), so regenerating it here
  // introduces no new risk. Auth0 only allows one phone provider per tenant in practice (see
  // this entity's own README), so scaffolding one for a tenant that already has one would
  // conflict with it on the next push.
  if (!existing) {
    const { api } = await bootstrapTenant(tenantsRoot, prompts, tenantName);
    const providers = await api.phoneProvider.list();
    assert(
      providers.length === 0,
      "A phone provider is already configured on the tenant - generating a blank scaffold here " +
        "would conflict with it on the next push. Pull the real content instead: " +
        `\`pull --file tenants/${tenantName}/phone-provider/provider.json\`.`
    );
  }

  const existingConfiguration = existing?.configuration as
    Record<string, unknown> | undefined;
  const existingCredentials = existing?.credentials as
    Record<string, unknown> | undefined;

  const name = await prompts.select(
    "Select a phone provider:",
    PROVIDER_NAMES.map((name) => ({ label: name, value: name }))
  );

  const credentials: Record<string, string> = {};
  for (const field of CREDENTIAL_FIELDS[name]) {
    credentials[field.key] = await promptCredentialField(
      prompts,
      field,
      existingCredentials?.[field.key] as string | undefined
    );
  }

  const deliveryMethods = await promptDeliveryMethods(prompts);

  let configuration: Record<string, unknown>;
  if (name === "twilio") {
    const sid = await requireText(
      prompts,
      "Twilio Account SID",
      existingConfiguration?.sid as string | undefined,
      "A Twilio Account SID is required."
    );
    const defaultFrom = await prompts.text(
      'Default "from" phone number (optional)',
      existingConfiguration?.default_from as string | undefined
    );
    const mssid = await prompts.text(
      "Messaging Service SID (optional)",
      existingConfiguration?.mssid as string | undefined
    );
    configuration = {
      sid,
      delivery_methods: deliveryMethods,
      ...(defaultFrom ? { default_from: defaultFrom } : {}),
      ...(mssid ? { mssid } : {}),
    };
  } else {
    configuration = { delivery_methods: deliveryMethods };
  }

  const record = {
    ...existing,
    name,
    disabled: existing?.disabled ?? false,
    credentials,
    configuration,
  };

  const filePath = await writeEntityRecord(tenantDir, entity, record, "provider");
  printStepDone(`${existing ? "Updated" : "Created"}: ${filePath}`);

  // Stubs a blank entry in tenants/<tenant>/.env for every ##NAME## placeholder this run just
  // wrote - same reasoning as emailProvider.ts's own call to this.
  await checkPlaceholderEnvValues(tenantDir, tenantName, entity, "provider");

  return [];
}
