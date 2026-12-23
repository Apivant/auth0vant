import { strict as assert } from "node:assert";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// The Management API itself requires this shape for an action module's name (lowercase letters,
// numbers, "_", "-", starting with a letter or number) - stricter than, and a superset-safe subset
// of, a merely-filesystem-safe name, so this is the only check needed here (unlike actions.ts's
// own isValidFilename, which only guards against characters the filesystem itself rejects).
const VALID_ACTION_MODULE_NAME = /^[a-z0-9][a-z0-9_-]*$/;

// Unlike an Action (named after its trigger plus a subname - see deriveActionName in actions.ts),
// a module isn't trigger-specific, so its template directory is only ever one level deep -
// "Action Module > Logger" - and the default name is just that one part, lowercased so it's a
// valid module name on its own (hitting enter on the prompt below with no input "just works")
// rather than offering a default this file's own validation would immediately reject.
export function deriveActionModuleName(templateDir: string): string {
  const parts = basename(templateDir).split(" > ");
  return parts.slice(1).join(" > ").toLowerCase();
}

// No template at all (no auth0-templates checkout, or the user picked "Blank") - just a minimal
// valid module: a name and an empty code.js stub, same "basic structure, left for a hand-edit"
// scope as customDomains.ts's own blank path.
const BLANK_CODE_STUB = "module.exports = {};\n";

export function writeActionModule(
  templateDir: string | undefined,
  tenantDir: string,
  name: string
): void {
  const actionModulesDir = join(tenantDir, "action-modules");
  const outputDir = join(actionModulesDir, name);
  const outputJsonPath = join(outputDir, "metadata.json");
  const outputCodePath = join(outputDir, "code.js");

  assert(!existsSync(outputDir), `Directory already exists: ${outputDir}`);

  let output: Record<string, unknown> = { name };
  mkdirSync(outputDir, { recursive: true });

  if (templateDir) {
    const metadataPath = join(templateDir, "metadata.json");
    const codePath = join(templateDir, "code.js");
    assert(
      existsSync(metadataPath),
      `No metadata.json found in template: ${templateDir}`
    );
    assert(existsSync(codePath), `No code.js found in template: ${templateDir}`);

    const {
      name: _name,
      code: _code,
      id: _id,
      ...metadata
    } = JSON.parse(readFileSync(metadataPath, "utf-8")) as Record<string, unknown>;
    void _name;
    void _code;
    void _id;
    output = { ...metadata, name };

    writeFileSync(outputJsonPath, JSON.stringify(output, null, 2) + "\n");
    copyFileSync(codePath, outputCodePath);
  } else {
    writeFileSync(outputJsonPath, JSON.stringify(output, null, 2) + "\n");
    writeFileSync(outputCodePath, BLANK_CODE_STUB);
  }

  printStepDone(`Created ${outputJsonPath}`);
  printStepDone(`Created ${outputCodePath}`);
}

export async function handleActionModule(
  tenantDir: string,
  templateDir: string | undefined,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const defaultName = templateDir ? deriveActionModuleName(templateDir) : "";
  const nameInput = await prompts.text(
    `Action module name${defaultName ? ` (default: ${defaultName})` : ""}`
  );
  const name = nameInput || defaultName;
  assert(name, "An action module name is required.");

  assert(
    VALID_ACTION_MODULE_NAME.test(name),
    `Action module name must match ${VALID_ACTION_MODULE_NAME} (lowercase letters, ` +
      `numbers, "_", and "-", starting with a letter or number) - got "${name}"`
  );

  writeActionModule(templateDir, tenantDir, name);

  const entity = findEntityDefinition("action-modules");
  if (!entity) throw new Error('"action-modules" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: name }];
}
