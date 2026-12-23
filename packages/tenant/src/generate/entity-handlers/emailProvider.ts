import { strict as assert } from "node:assert";
import type { Management } from "auth0";
import {
  ManagementApiError,
  printStepDone,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../../bootstrapTenant.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { checkPlaceholderEnvValues } from "../../importPreflight.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// The SDK's own type (types only - see management-api/AGENTS.md's "only for its TypeScript
// types" rule; nothing here imports a runtime value from "auth0"). CREDENTIAL_FIELDS below is
// typed as Record<ProviderName, ...>, so TS already refuses to compile if a name is ever
// missing or misspelled - PROVIDER_NAMES is derived from its keys rather than kept as a second,
// separately-maintained list that could drift from it.
type ProviderName = Management.EmailProviderNameEnum;

// One entry per field "credentials" needs for a given provider name - confirmed against the
// installed SDK's own EmailProviderCredentialsSchema union (see
// management-api/email-provider/README.md) and, for "resend" specifically (missing from that
// union's own doc comment, a newer addition), Auth0's own blog/docs for configuring it. "custom"
// is Action-backed and takes no credentials at all - confirmed via the SDK's own
// ExtensibilityEmailProviderCredentials, an empty interface.
interface CredentialField {
  key: string;
  label: string;
  // Whether this field's value is a real secret worth offering a ##NAME## placeholder for
  // (keywordPlaceholders.ts), rather than typing in plain text - an identifier (domain, region,
  // smtp_user, accessKeyId, tenantId/clientId) isn't one, even though it sits next to real secrets
  // in the same credentials object.
  secret: boolean;
  optional?: boolean;
}

const CREDENTIAL_FIELDS: Record<ProviderName, CredentialField[]> = {
  mandrill: [{ key: "api_key", label: "API key", secret: true }],
  sendgrid: [{ key: "api_key", label: "API key", secret: true }],
  resend: [{ key: "api_key", label: "API key", secret: true }],
  sparkpost: [
    { key: "api_key", label: "API key", secret: true },
    {
      key: "region",
      label: 'Region ("eu" for Western Europe, blank for North America)',
      secret: false,
      optional: true,
    },
  ],
  mailgun: [
    { key: "api_key", label: "API key", secret: true },
    { key: "domain", label: "Domain", secret: false },
    {
      key: "region",
      label: 'Region ("eu" for Europe, blank otherwise)',
      secret: false,
      optional: true,
    },
  ],
  ses: [
    { key: "accessKeyId", label: "Access key ID", secret: false },
    { key: "secretAccessKey", label: "Secret access key", secret: true },
    { key: "region", label: "AWS region (e.g. us-east-1)", secret: false },
  ],
  smtp: [
    { key: "smtp_host", label: "SMTP host", secret: false },
    { key: "smtp_port", label: "SMTP port", secret: false },
    { key: "smtp_user", label: "SMTP username", secret: false },
    { key: "smtp_pass", label: "SMTP password", secret: true },
  ],
  azure_cs: [{ key: "connectionString", label: "Connection string", secret: true }],
  ms365: [
    { key: "tenantId", label: "Tenant ID", secret: false },
    { key: "clientId", label: "Client ID", secret: false },
    { key: "clientSecret", label: "Client secret", secret: true },
  ],
  custom: [],
};

const PROVIDER_NAMES = Object.keys(CREDENTIAL_FIELDS) as ProviderName[];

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

// A placeholder already looks like "##NAME##" - keywordPlaceholders.ts's own pattern, repeated
// here rather than imported since that module only exports a global-flagged regex (stateful
// between calls, wrong for a plain one-off test like this).
const PLACEHOLDER_SHAPE = /^##[A-Za-z0-9_]+##$/;

// Always a ##NAME## placeholder for a secret field (keywordPlaceholders.ts), never typed in
// directly - same "keep the real value out of this file" reasoning as
// offerToScaffoldBlankSecrets already enforces for actions' secrets[].value, just without asking
// first (confirmed with the user 2026-12-16 - no existing mechanism to reuse directly either way,
// since that one's specific to the secrets[] array shape, not a flat credentials object; see
// management-api/email-provider/README.md's "credentials is write-only" section for why this
// object needs its own handling regardless). Regenerating over a field that's already a
// placeholder keeps it exactly as it is rather than asking for a new env var name every run.
async function promptCredentialField(
  prompts: PromptSession,
  field: CredentialField,
  existingValue: string | undefined
): Promise<string | undefined> {
  const label = field.optional ? `${field.label} (optional)` : field.label;

  if (!field.secret) {
    const value = await prompts.text(label, existingValue);
    return value || undefined;
  }

  if (existingValue && PLACEHOLDER_SHAPE.test(existingValue)) {
    return existingValue;
  }

  const defaultName = `EMAIL_PROVIDER_${field.key.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
  const nameInput = await prompts.text(
    `Env var name for "${label}" (default: ${defaultName})`
  );
  return `##${nameInput || defaultName}##`;
}

// Returns [] unconditionally - "email-provider" has no create() on its registry entry (see
// entityRegistry.ts's own comment), so there's never anything for import to do with it; pushing
// the generated file is what actually creates it on the tenant.
export async function handleEmailProvider({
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
  const entity = findEntityDefinition("email-provider");
  if (!entity) throw new Error('"email-provider" isn\'t registered in entityRegistry.ts');

  const existing = await readExistingRecord(tenantDir, entity, "provider");

  // Only a brand-new local record needs the live check below - one that's already local has
  // already been seen (a real pull, or an earlier generate run), so overwriting it here introduces
  // no new risk. There's no partial-update concept for this entity worth preserving beyond that -
  // regenerating means genuinely reconfiguring the provider, not touching one field the way
  // Email Template's own subject-only regenerate does.
  if (!existing) {
    const { api } = await bootstrapTenant(tenantsRoot, prompts, tenantName);
    const configured = await api.emailProvider.get().then(
      () => true,
      (err: unknown) => {
        if (err instanceof ManagementApiError && err.status === 404) return false;
        throw err;
      }
    );
    assert(
      !configured,
      "An email provider is already configured on the tenant - generating a blank scaffold " +
        "here would wipe it out on the next push. Pull the real content instead: " +
        `\`pull --file tenants/${tenantName}/email-provider/provider.json\`.`
    );
  }

  const existingCredentials = existing?.credentials as
    Record<string, unknown> | undefined;
  const name = await prompts.select(
    "Select an email provider:",
    PROVIDER_NAMES.map((name) => ({ label: name, value: name }))
  );
  const defaultFromAddress = await prompts.text(
    'Default "from" address',
    existing?.default_from_address as string | undefined
  );

  const credentials: Record<string, string> = {};
  for (const field of CREDENTIAL_FIELDS[name]) {
    const value = await promptCredentialField(
      prompts,
      field,
      existingCredentials?.[field.key] as string | undefined
    );
    if (value) credentials[field.key] = value;
  }

  const record = {
    ...existing,
    name,
    enabled: existing?.enabled ?? true,
    ...(defaultFromAddress ? { default_from_address: defaultFromAddress } : {}),
    credentials,
  };

  const filePath = await writeEntityRecord(tenantDir, entity, record, "provider");
  printStepDone(`${existing ? "Updated" : "Created"}: ${filePath}`);

  // Stubs a blank entry in tenants/<tenant>/.env for every ##NAME## placeholder this run just
  // wrote (never overwrites one already there) and warns about any still blank - the same
  // pre-flight check `push --import`/generate's own "import this now?" offer already runs before
  // ever calling the API, just run here too so the env var exists and is visible right away
  // instead of only surfacing the first time this file is pushed or imported.
  await checkPlaceholderEnvValues(tenantDir, tenantName, entity, "provider");

  return [];
}
