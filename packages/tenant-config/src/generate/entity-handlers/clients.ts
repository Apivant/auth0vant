import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import {
  loadProjectConfig,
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

export async function handleClient(
  templateDir: string,
  tenantDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const templatePath = join(templateDir, "client.json");
  assert(existsSync(templatePath), `No client.json found in template: ${templateDir}`);

  const template = JSON.parse(readFileSync(templatePath, "utf-8")) as Record<
    string,
    unknown
  >;

  const defaultName = deriveClientName(templateDir);
  const nameInput = await prompts.text(`App name (default: ${defaultName})`);
  const name = nameInput || defaultName;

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
  console.log(`\nCreated: ${outputPath}`);

  const entity = findEntityDefinition("clients");
  if (!entity) throw new Error('"clients" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: name }];
}
