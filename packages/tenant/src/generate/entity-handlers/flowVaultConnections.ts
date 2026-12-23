import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { checkPlaceholderEnvValues } from "../../importPreflight.js";
import { resolveTenantDomain } from "../../resolveTenantDomain.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// Mirrors the SDK's own FlowsVaultConnectionAppIdXxxEnum union - confirmed against
// CreateFlowsVaultConnectionRequestContent's 20 app_id-specific variants (see
// management-api/flow-vault-connections/README.md).
const APP_IDS = [
  "ACTIVECAMPAIGN",
  "AIRTABLE",
  "AUTH0",
  "BIGQUERY",
  "CLEARBIT",
  "DOCUSIGN",
  "GOOGLE_SHEETS",
  "HTTP",
  "HUBSPOT",
  "JWT",
  "MAILCHIMP",
  "MAILJET",
  "PIPEDRIVE",
  "SALESFORCE",
  "SENDGRID",
  "SLACK",
  "STRIPE",
  "TELEGRAM",
  "TWILIO",
  "WHATSAPP",
  "ZAPIER",
] as const;

interface ClientEntry {
  name: string;
  client_id: string;
}

function readClients(clientsDir: string): ClientEntry[] {
  if (!existsSync(clientsDir)) return [];
  return readdirSync(clientsDir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      const client = JSON.parse(readFileSync(join(clientsDir, f), "utf-8")) as Record<
        string,
        unknown
      >;
      if (typeof client.name !== "string" || typeof client.client_id !== "string")
        return [];
      return [{ name: client.name, client_id: client.client_id }];
    });
}

function isValidFilename(name: string): boolean {
  if (!name) return false;
  return !/[/\\:*?"<>|]/.test(name);
}

// AUTH0 is the one app_id this project can meaningfully scaffold without a real OAuth handshake -
// it authenticates as one of this tenant's own M2M clients, which already exists locally. Every
// other app_id (Slack, Salesforce, ...) needs a real OAuth/API-key setup only Auth0's own
// dashboard can walk a user through, so those are created with no `setup` at all - a valid create
// variant for every app_id (confirmed against the SDK's own "Uninitialized" types) - and finished
// later outside this tool.
async function promptAuth0Setup({
  tenantDir,
  prompts,
}: {
  tenantDir: string;
  prompts: PromptSession;
}): Promise<Record<string, unknown>> {
  const clients = readClients(join(tenantDir, "clients"));
  assert(
    clients.length > 0,
    "No clients with a client_id found locally - generate or pull a client first."
  );

  const client = await prompts.select(
    "Which local client should this connection authenticate as?",
    clients.map((c) => ({ label: `${c.name} (${c.client_id})`, value: c }))
  );

  const domain = resolveTenantDomain(tenantDir);
  assert(
    domain,
    "Couldn't resolve this tenant's domain - pull resource-servers, or set it in " +
      ".auth0vant.json, first."
  );

  const defaultAudience = `https://${domain}/api/v2/`;
  const audienceInput = await prompts.text(
    `API audience this client will call (default: ${defaultAudience})`
  );
  const audience = audienceInput || defaultAudience;

  const defaultSecretName = `VAULT_${client.name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")}_CLIENT_SECRET`;
  const secretNameInput = await prompts.text(
    `Env var name for "${client.name}"'s client secret (default: ${defaultSecretName})`
  );
  const clientSecret = `##${secretNameInput || defaultSecretName}##`;

  return {
    type: "OAUTH_APP",
    client_id: client.client_id,
    client_secret: clientSecret,
    domain,
    audience,
  };
}

export async function handleFlowVaultConnection({
  tenantDir,
  tenantName,
  prompts,
}: {
  tenantDir: string;
  tenantName: string;
  prompts: PromptSession;
}): Promise<CreatedRecord[]> {
  const name = await prompts.text("Vault connection name");
  assert(name, "A name is required.");
  assert(isValidFilename(name), `Invalid name for a filename: "${name}"`);

  const appId = await prompts.select(
    "Which service is this connection for?",
    APP_IDS.map((id) => ({ label: id, value: id }))
  );

  const setup =
    appId === "AUTH0" ? await promptAuth0Setup({ tenantDir, prompts }) : undefined;

  const connectionsDir = join(tenantDir, "flow-vault-connections");
  const outputPath = join(connectionsDir, `${name}.json`);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  const output = { name, app_id: appId, ...(setup ? { setup } : {}) };

  if (!existsSync(connectionsDir)) {
    mkdirSync(connectionsDir, { recursive: true });
  }

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);

  const entity = findEntityDefinition("flow-vault-connections");
  if (!entity)
    throw new Error('"flow-vault-connections" isn\'t registered in entityRegistry.ts');

  // Stubs a blank entry in tenants/<tenant>/.env for the ##NAME## placeholder this run just wrote
  // (AUTH0 app_id only - every other app_id has no setup at all yet).
  await checkPlaceholderEnvValues(tenantDir, tenantName, entity, name);

  return [{ entity, baseFileName: name }];
}
