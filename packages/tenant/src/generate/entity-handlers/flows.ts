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

export function deriveFlowName(templateDir: string): string {
  const parts = basename(templateDir).split(" > ");
  return parts.slice(1).join(" > ");
}

interface VaultConnectionEntry {
  name: string;
  // Absent for a local connection that hasn't been imported yet - see readVaultConnections and
  // forms.ts's identical FlowEntry.id for the same reasoning on the Forms/Flows side of this.
  id?: string;
}

// Every local vault connection file, real id or not - broadened the same way, and for the same
// reason, as forms.ts's own readFlows (see that file's comment): a connection can be a same-batch
// sibling this run hasn't imported yet, not just an already-live one.
function readVaultConnections(vaultConnectionsDir: string): VaultConnectionEntry[] {
  if (!existsSync(vaultConnectionsDir)) return [];
  return readdirSync(vaultConnectionsDir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      const connection = JSON.parse(
        readFileSync(join(vaultConnectionsDir, f), "utf-8")
      ) as Record<string, unknown>;
      if (typeof connection.name !== "string") return [];
      return [
        {
          name: connection.name,
          id: typeof connection.id === "string" ? connection.id : undefined,
        },
      ];
    });
}

// Any connection_id found anywhere in the template gets replaced - not just a `null` placeholder.
// A hand-authored template can use `null` to mark "fill this in" (self-documenting, and the
// convention `auth0-templates` itself now uses), but a template is just as often a flow exported
// straight from another tenant, still carrying *that* tenant's own real connection id - either
// way, the value is never valid to reuse verbatim in a different tenant (confirmed with the user,
// 2026-12-16), so this doesn't special-case what the existing value looks like at all. Prompts
// once for which local vault connection the flow should use (every real template so far needs at
// most one, so there's nothing a distinct existing value would disambiguate between), then
// substitutes that connection's real id everywhere any connection_id was found
// (findNestedKeyValues/replaceNestedKeyValues - the same recursive-scan shape
// deleteEntity.ts's own assertNoFlowReferencesConnection uses to block a referenced connection's
// delete). A template with no connection_id at all (e.g. "Flow > Generate OTP & Send Email",
// which only uses Auth0's own built-in email-sending action) skips this entirely.
async function resolveConnectionPlaceholder(
  template: Record<string, unknown>,
  tenantDir: string,
  prompts: PromptSession
): Promise<Record<string, unknown>> {
  const existingValues = findNestedKeyValues(template, "connection_id");
  if (existingValues.length === 0) return template;

  const connections = readVaultConnections(join(tenantDir, "flow-vault-connections"));
  assert(
    connections.length > 0,
    "This flow references a vault connection, but no local flow-vault-connections exist yet - " +
      "generate or pull one first."
  );

  const connection = await prompts.select(
    "Which vault connection does this flow use?",
    connections.map((c) => ({
      label: c.id ? `${c.name} (${c.id})` : `${c.name} (not yet imported)`,
      value: c,
    }))
  );

  const connectionRef =
    connection.id ?? buildCrossReferenceMarker("flow-vault-connections", connection.name);
  const replacements = new Map(existingValues.map((value) => [value, connectionRef]));
  return replaceNestedKeyValues(template, "connection_id", replacements) as Record<
    string,
    unknown
  >;
}

export async function writeFlow(
  templateDir: string,
  tenantDir: string,
  name: string,
  prompts: PromptSession
): Promise<void> {
  const flowPath = join(templateDir, "flow.json");
  assert(existsSync(flowPath), `No flow.json found in template: ${templateDir}`);

  const flowsDir = join(tenantDir, "flows");
  const outputPath = join(flowsDir, `${name}.json`);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  const { id: _id, ...template } = JSON.parse(readFileSync(flowPath, "utf-8")) as Record<
    string,
    unknown
  >;
  void _id;

  const resolved = await resolveConnectionPlaceholder(template, tenantDir, prompts);
  const output = { ...resolved, name };

  if (!existsSync(flowsDir)) {
    mkdirSync(flowsDir, { recursive: true });
  }

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);
}

// The standalone "Flow" generate type - template-only, no blank path (confirmed with the user,
// 2026-12-16: a flow's actions are too template-specific to scaffold generically, unlike
// API/Grant/Action Module/Action). Prompts for a name (defaulting to the template's own), then
// delegates to writeFlow. Reports a CreatedRecord now that "flows" is a registered entity (see
// entityRegistry.ts) - solutions.ts's own embedded Flow handling predates that.
export async function handleFlow(
  templateDir: string,
  tenantDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const defaultName = deriveFlowName(templateDir);
  const nameInput = await prompts.text(`Flow name (default: ${defaultName})`);
  const name = nameInput || defaultName;

  await writeFlow(templateDir, tenantDir, name, prompts);

  const entity = findEntityDefinition("flows");
  if (!entity) throw new Error('"flows" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: name }];
}
