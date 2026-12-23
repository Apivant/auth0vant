import { strict as assert } from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

const here = dirname(fileURLToPath(import.meta.url));

// Bundled copy of auth0-templates' own "ULP Template > Blank" content, so this works with no
// templates directory checked out at all - same reasoning as Partial's built-ins (see
// promptPartials.ts), just with real starter content instead of an empty stub, since there's a
// real, sensible default to offer here.
const BUILT_IN_STARTER_PATH = join(here, "universalLoginTemplate.liquid");

interface TemplateOption {
  label: string;
  readContent: () => string;
}

function builtInOptions(): TemplateOption[] {
  return [
    { label: "Starter", readContent: () => readFileSync(BUILT_IN_STARTER_PATH, "utf-8") },
  ];
}

// Mirrors the real auth0-templates convention already in use for this type -
// "ULP Template > <name>/universal_login.json" pointing (via its own "body" field) at the real
// "*.liquid" file next to it - same metadata-pointer shape clients.ts/flows.ts/etc. already read
// for their own template types, just named for this one.
function readExternalTemplate(templatesDir: string, templateDirName: string): string {
  const templateDir = join(templatesDir, templateDirName);
  const metadataPath = join(templateDir, "universal_login.json");
  assert(
    existsSync(metadataPath),
    `No universal_login.json found in template: ${templateDir}`
  );

  const metadata = JSON.parse(readFileSync(metadataPath, "utf-8")) as { body?: string };
  assert(typeof metadata.body === "string", `"${metadataPath}" is missing "body"`);

  return readFileSync(join(templateDir, metadata.body), "utf-8");
}

function externalOptions(
  templatesDir: string | undefined,
  templateNames: readonly string[]
): TemplateOption[] {
  if (!templatesDir) return [];
  const prefix = "ULP Template > ";
  return templateNames
    .filter((name) => name.startsWith(prefix))
    .map((name) => ({
      label: name.slice(prefix.length),
      readContent: () => readExternalTemplate(templatesDir, name),
    }));
}

// undefined when nothing's local yet (first generate for this tenant).
async function readExistingBody(
  tenantDir: string,
  entity: EntityDefinition
): Promise<string | undefined> {
  try {
    const record = await readEntityRecord(tenantDir, entity, "template");
    return typeof record.body === "string" ? record.body : undefined;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

// Returns [] unconditionally - "branding-ulp" is a singleton with no create(), so there's never
// anything for import to do with it (same reasoning as errorPage.ts's own handleErrorPage).
export async function handleUniversalLoginTemplate(
  tenantDir: string,
  templatesDir: string | undefined,
  templateNames: readonly string[],
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const entity = findEntityDefinition("branding-ulp");
  if (!entity) {
    throw new Error('"branding-ulp" isn\'t registered in entityRegistry.ts');
  }

  // A same-labeled external template overrides the built-in one, same precedent as Partial.
  const external = externalOptions(templatesDir, templateNames);
  const externalLabels = new Set(external.map((option) => option.label));
  const options = [
    ...builtInOptions().filter((option) => !externalLabels.has(option.label)),
    ...external,
  ];

  const choice = await prompts.select(
    "Select a template:",
    options.map((option) => ({ label: option.label, value: option }))
  );

  const existingBody = await readExistingBody(tenantDir, entity);
  if (existingBody) {
    const overwrite = await prompts.confirm(
      `"${entity.name}/body.liquid" already has content - overwrite?`
    );
    if (!overwrite) {
      console.log("Cancelled.");
      return [];
    }
  }

  const filePath = await writeEntityRecord(tenantDir, entity, {
    body: choice.readContent(),
  });
  printStepDone(`Updated: ${filePath}`);
  return [];
}
