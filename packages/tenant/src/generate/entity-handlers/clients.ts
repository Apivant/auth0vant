import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import {
  loadProjectConfig,
  printStepDone,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

function applyUrlsForAppType(
  client: Record<string, unknown>,
  appType: string,
  localAppPort: number,
  deployedAppBaseUrl: string | undefined
): Record<string, unknown> {
  if (appType === "non_interactive") {
    const { callbacks, allowed_logout_urls, web_origins, ...rest } = client;
    void callbacks;
    void allowed_logout_urls;
    void web_origins;
    return rest;
  }

  // Make sure the callbacks from our testing app(s) are included
  const localUrl = `http://localhost:${localAppPort}`;
  const baseUrls = [localUrl, ...(deployedAppBaseUrl ? [deployedAppBaseUrl] : [])];

  return {
    ...client,
    callbacks: [],
    allowed_logout_urls: baseUrls,
    ...(appType !== "regular_web" && { web_origins: baseUrls }),
  };
}

function isValidFilename(name: string): boolean {
  if (!name) return false;
  return !/[/\\:*?"<>|]/.test(name);
}

export function deriveClientName(templateDir: string): string {
  const parts = basename(templateDir).split(" > ");
  return parts.slice(1).join(" > ");
}

// Does everything but decide the name - solutions.ts's own writeEntity calls this directly with a
// name it already has (its own default-or-override, same as writeAction/writeFlow/writeForm), so
// a Solution's own "name" override (e.g. "Generate users for backend testing"'s own
// "Client > Web Application (embedded)" entry) is honored instead of silently ignored by a second,
// redundant name prompt. handleClient below is the standalone "Client" generate type - it prompts
// for the name itself, then delegates here, the same split forms.ts/flows.ts already use for
// writeForm/handleForm and writeFlow/handleFlow.
export async function writeClient(
  templateDir: string,
  tenantDir: string,
  name: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const templatePath = join(templateDir, "client.json");
  assert(existsSync(templatePath), `No client.json found in template: ${templateDir}`);

  const template = JSON.parse(readFileSync(templatePath, "utf-8")) as Record<
    string,
    unknown
  >;

  assert(isValidFilename(name), `Invalid name for a filename: "${name}"`);

  const clientsDir = join(tenantDir, "clients");
  const outputPath = join(clientsDir, `${name}.json`);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  const description = await prompts.text("Description (press Enter to skip)");
  const logoUriInput = await prompts.text("Logo image URL (press Enter for default)");
  const logo_uri =
    logoUriInput ||
    "https://cdn.prod.website-files.com/66e9c2166392185c80ae1910/66e9c2166392185c80ae1968_ios-256x256.png";
  const hideFromDemo = await prompts.confirm("Hide from demo clients?");
  const promote = await prompts.confirm("Promote to higher environments?");

  if (!existsSync(clientsDir)) {
    mkdirSync(clientsDir, { recursive: true });
  }

  const existingMetadata = (template.client_metadata ?? {}) as Record<string, string>;
  const client_metadata: Record<string, string> = {
    ...existingMetadata,
    ...(hideFromDemo && { hide_from_demo: "true" }),
    promote: promote ? "true" : "false",
  };

  const appType = template.app_type as string | undefined;

  const { localAppPort, deployedAppBaseUrl } = loadProjectConfig(process.cwd());
  const initiate_login_uri =
    deployedAppBaseUrl ?? (template.initiate_login_uri as string | undefined) ?? "";

  const output = applyUrlsForAppType(
    {
      ...template,
      name,
      ...(description && { description }),
      logo_uri,
      initiate_login_uri,
      client_metadata,
    },
    appType ?? "",
    localAppPort,
    deployedAppBaseUrl
  );

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);

  const entity = findEntityDefinition("clients");
  if (!entity) throw new Error('"clients" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: name }];
}

// The standalone "Client" generate type - prompts for a name (defaulting to the template's own),
// then delegates to writeClient.
export async function handleClient(
  templateDir: string,
  tenantDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const defaultName = deriveClientName(templateDir);
  const nameInput = await prompts.text(`App name (default: ${defaultName})`);
  const name = nameInput || defaultName;

  return writeClient(templateDir, tenantDir, name, prompts);
}

export interface ResolvedClient {
  name: string;
  // Absent when a brand-new client was just created this run (not yet imported) - grants.ts's own
  // resolveOrCreateGrantForClient uses this the same way grants.ts's broadened client picker
  // already does: a real client_id when there is one, a "$$clients:<name>$$" cross-reference
  // marker (resolved at import time) when there isn't.
  client_id?: string;
}

function readLocalClients(clientsDir: string): Record<string, unknown>[] {
  if (!existsSync(clientsDir)) return [];
  return readdirSync(clientsDir)
    .filter((f) => f.endsWith(".json"))
    .map(
      (f) =>
        JSON.parse(readFileSync(join(clientsDir, f), "utf-8")) as Record<string, unknown>
    );
}

// Only ever an already-imported client (a real client_id) counts as "existing" to match against -
// a client this same run already created but hasn't imported yet isn't a pre-existing match, it's
// just created (findLocalClientsOfSameShape would otherwise match a client against itself).
// Matches on exactly what defines a client's "type" for this purpose: app_type (exact, when the
// template declares one) and grant_types (every one the template declares must be present on the
// candidate - a candidate is allowed to have more). Every other field (name, description, urls) is
// deliberately instance-specific and never part of the comparison.
function findLocalClientsOfSameShape(
  tenantDir: string,
  template: Record<string, unknown>
): ResolvedClient[] {
  const templateAppType = template.app_type as string | undefined;
  const templateGrantTypes = Array.isArray(template.grant_types)
    ? (template.grant_types as string[])
    : [];

  return readLocalClients(join(tenantDir, "clients"))
    .filter(
      (client) => typeof client.client_id === "string" && typeof client.name === "string"
    )
    .filter((client) => {
      if (templateAppType && client.app_type !== templateAppType) return false;
      const grantTypes = Array.isArray(client.grant_types)
        ? (client.grant_types as string[])
        : [];
      return templateGrantTypes.every((grantType) => grantTypes.includes(grantType));
    })
    .map((client) => ({
      name: client.name as string,
      client_id: client.client_id as string,
    }));
}

// For a "Client" Solution entry declaring `matchExisting: true` (see solutions.ts) - offers every
// already-imported local client of the same shape as this template (same app_type/grant_types),
// plus the option to create a new one from it instead. Falls straight to creating one when nothing
// matches, rather than asking a question with only one real answer (same reasoning as
// eventStreams.ts's own selectDestinationAction).
export async function resolveOrCreateClient(
  templateDir: string,
  tenantDir: string,
  name: string,
  prompts: PromptSession
): Promise<{ created: CreatedRecord[]; client: ResolvedClient }> {
  const templatePath = join(templateDir, "client.json");
  assert(existsSync(templatePath), `No client.json found in template: ${templateDir}`);
  const template = JSON.parse(readFileSync(templatePath, "utf-8")) as Record<
    string,
    unknown
  >;

  const matches = findLocalClientsOfSameShape(tenantDir, template);
  if (matches.length > 0) {
    const choice = await prompts.select<ResolvedClient | "__new__">(
      "Found an existing client of this same shape - use one, or create a new one?",
      [
        ...matches.map((client) => ({
          label: `${client.name} (${client.client_id})`,
          value: client as ResolvedClient | "__new__",
        })),
        { label: "Create a new one", value: "__new__" as const },
      ]
    );
    if (choice !== "__new__") {
      printStepDone(`Using existing client: ${choice.name}`);
      return { created: [], client: choice };
    }
  }

  const created = await writeClient(templateDir, tenantDir, name, prompts);
  return { created, client: { name } };
}
