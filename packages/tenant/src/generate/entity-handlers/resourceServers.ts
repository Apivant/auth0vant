import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

function isValidFilename(name: string): boolean {
  if (!name) return false;
  return !/[/\\:*?"<>|]/.test(name);
}

// templateDir is optional - with none (no auth0-templates checkout, or the user picked "Blank"),
// this just prompts for name/identifier directly with no defaults to fall back to, same two
// fields either way.
export async function handleResourceServer(
  tenantDir: string,
  templateDir: string | undefined,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  let template: Record<string, unknown> = {};
  if (templateDir) {
    const templatePath = join(templateDir, "api.json");
    assert(existsSync(templatePath), `No api.json found in template: ${templateDir}`);
    template = JSON.parse(readFileSync(templatePath, "utf-8")) as Record<string, unknown>;
  }

  const defaultName = typeof template.name === "string" ? template.name : "";
  const nameInput = await prompts.text(
    `API name${defaultName ? ` (default: ${defaultName})` : ""}`
  );
  const name = nameInput || defaultName;
  assert(name, "An API name is required.");
  assert(isValidFilename(name), `Invalid name for a filename: "${name}"`);

  const defaultIdentifier =
    typeof template.identifier === "string" ? template.identifier : "";
  const identifierInput = await prompts.text(
    `Identifier / audience${defaultIdentifier ? ` (default: ${defaultIdentifier})` : ""}`
  );
  const identifier = identifierInput || defaultIdentifier;
  assert(identifier, "An identifier is required.");

  const resourceServersDir = join(tenantDir, "resource-servers");
  const outputPath = join(resourceServersDir, `${name}.json`);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  const output = { ...template, name, identifier };

  if (!existsSync(resourceServersDir)) {
    mkdirSync(resourceServersDir, { recursive: true });
  }

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);

  const entity = findEntityDefinition("resource-servers");
  if (!entity)
    throw new Error('"resource-servers" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: name }];
}
