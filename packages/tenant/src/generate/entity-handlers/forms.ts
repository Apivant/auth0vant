import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { buildCrossReferenceMarker } from "../../crossReferenceMarkers.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import {
  findNestedKeyValues,
  replaceNestedKeyValues,
} from "../../findNestedKeyValues.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

export function deriveFormName(templateDir: string): string {
  const parts = basename(templateDir).split(" > ");
  return parts.slice(1).join(" > ");
}

interface FlowEntry {
  name: string;
  // Absent for a local flow that hasn't been imported yet - a sibling this same generate run (or
  // an earlier one) created but hasn't pushed live. Still offered below - see resolveFlowPlaceholders.
  id?: string;
}

// Every local flow file, real id or not - not just the already-imported ones. A flow created
// moments earlier in the same solution run (see solutions.ts) has no real id yet, but is still the
// right thing to reference: resolveFlowPlaceholders writes a cross-reference marker for one of
// these instead of a real id, resolved generically once it's actually been imported (see
// resolveCrossReferences.ts) - confirmed with the user, 2026-12-18, this needs to work the same way
// whether the flow was generated standalone beforehand or alongside this form in one solution.
function readFlows(flowsDir: string): FlowEntry[] {
  if (!existsSync(flowsDir)) return [];
  return readdirSync(flowsDir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      const flow = JSON.parse(readFileSync(join(flowsDir, f), "utf-8")) as Record<
        string,
        unknown
      >;
      if (typeof flow.name !== "string") return [];
      return [{ name: flow.name, id: typeof flow.id === "string" ? flow.id : undefined }];
    });
}

function describePlaceholder(value: unknown): string {
  return typeof value === "string" ? `"${value}"` : "this flow reference";
}

// Any flow_id found anywhere in the template gets replaced - one prompt per distinct existing
// value, unlike flows' own connection_id (which only ever needs one connector per flow so far): a
// form commonly references several *different* flows at once (e.g. "Form > Change Email with
// Verification" references four, by node), so collapsing every occurrence into a single answer
// would pick the wrong flow for at least some of them. Whatever an existing value looks like -
// `null` in a hand-authored template, a flow's own name (the only convention auth0-templates has
// used for this field so far, e.g. "Generate OTP & Send Email"), or a real foreign-tenant id from
// a form exported straight from another tenant - it's never valid to reuse verbatim here, so
// nothing is special-cased; each distinct value just gets its own prompt
// (findNestedKeyValues/replaceNestedKeyValues - the same recursive-scan shape
// deleteEntity.ts's own assertNoFormReferencesFlow uses to block a referenced flow's delete).
async function resolveFlowPlaceholders(
  template: Record<string, unknown>,
  tenantDir: string,
  prompts: PromptSession
): Promise<Record<string, unknown>> {
  const existingValues = [...new Set(findNestedKeyValues(template, "flow_id"))];
  if (existingValues.length === 0) return template;

  const flows = readFlows(join(tenantDir, "flows"));
  assert(
    flows.length > 0,
    "This form references a flow, but no local flows exist yet - generate or pull one first."
  );

  const replacements = new Map<unknown, string>();
  for (const value of existingValues) {
    const flow = await prompts.select(
      `Which flow does ${describePlaceholder(value)} map to?`,
      flows.map((f) => ({
        label: f.id ? `${f.name} (${f.id})` : `${f.name} (not yet imported)`,
        value: f,
      }))
    );
    replacements.set(value, flow.id ?? buildCrossReferenceMarker("flows", flow.name));
  }

  return replaceNestedKeyValues(template, "flow_id", replacements) as Record<
    string,
    unknown
  >;
}

export async function writeForm(
  templateDir: string,
  tenantDir: string,
  name: string,
  prompts: PromptSession
): Promise<void> {
  const formPath = join(templateDir, "form.json");
  assert(existsSync(formPath), `No form.json found in template: ${templateDir}`);

  const formsDir = join(tenantDir, "forms");
  const outputPath = join(formsDir, `${name}.json`);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  const { id: _id, ...template } = JSON.parse(readFileSync(formPath, "utf-8")) as Record<
    string,
    unknown
  >;
  void _id;

  const resolved = await resolveFlowPlaceholders(template, tenantDir, prompts);
  const output = { ...resolved, name };

  if (!existsSync(formsDir)) {
    mkdirSync(formsDir, { recursive: true });
  }

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);
}

// The standalone "Form" generate type - template-only, no blank path (same reasoning as "Flow":
// a form's nodes are too template-specific to scaffold generically). Prompts for a name
// (defaulting to the template's own), then delegates to writeForm. Reports a CreatedRecord now
// that "forms" is a registered entity (see entityRegistry.ts) - solutions.ts's own embedded Form
// handling predates that.
export async function handleForm(
  templateDir: string,
  tenantDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const defaultName = deriveFormName(templateDir);
  const nameInput = await prompts.text(`Form name (default: ${defaultName})`);
  const name = nameInput || defaultName;

  await writeForm(templateDir, tenantDir, name, prompts);

  const entity = findEntityDefinition("forms");
  if (!entity) throw new Error('"forms" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: name }];
}
