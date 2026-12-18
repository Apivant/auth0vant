import { strict as assert } from "node:assert";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { selectMultiple } from "../../selectMultiple.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

function isValidFilename(name: string): boolean {
  if (!name) return false;
  return !/[/\\:*?"<>|]/.test(name);
}

// The trigger/version pairs this project's own Action smoke-test harness documents support for
// (packages/tenant-config/README.md's own table, @auth0/actions' test subpaths) - the canonical,
// versioned list to offer when generating a blank Action with no template to read
// supported_triggers from.
const BLANK_ACTION_TRIGGERS = [
  { id: "post-login", version: "v3" },
  { id: "post-user-registration", version: "v2" },
  { id: "pre-user-registration", version: "v2" },
  { id: "post-change-password", version: "v2" },
  { id: "password-reset-post-challenge", version: "v1" },
  { id: "send-phone-message", version: "v2" },
  { id: "custom-email-provider", version: "v1" },
  { id: "custom-phone-provider", version: "v1" },
  { id: "custom-token-exchange", version: "v1" },
  { id: "credentials-exchange", version: "v2" },
  { id: "event-stream", version: "v1" },
] as const;

// kebab-case -> "Title Case With Spaces", e.g. "post-login" -> "Post Login" - shared by the
// trigger select prompt's own label and the blank-Action default name below, so both always agree
// with each other and with the mechanical PascalCase this file's own triggerHandlerName derives
// (just with spaces kept instead of removed).
function triggerDisplayName(triggerId: string): string {
  return triggerId
    .split("-")
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(" ");
}

// Confirmed against every real Action template in auth0-templates that has one (post-login,
// pre-user-registration, custom-token-exchange, custom-phone-provider, event-stream, even the
// trickier password-hash-migration -> onExecutePasswordHashMigration), not assumed.
function triggerHandlerName(triggerId: string): string {
  return `onExecute${triggerDisplayName(triggerId).replace(/ /g, "")}`;
}

export function deriveActionName(templateDir: string): string {
  const parts = basename(templateDir).split(" > ");
  const trigger = parts[1] ?? "";
  const subname = parts.slice(2).join(" > ");
  return `[${trigger}] ${subname}`;
}

// Every action-module this tenant already has locally, by its real API `name` (what an Action's
// own `modules[].module_name` has to match - not necessarily the same as the directory name, if
// someone generated or renamed it with different casing/punctuation along the way) - falls back to
// the directory name only when metadata.json is missing or unreadable, same reasoning as
// writeAction's own defensive template-metadata handling below.
function localActionModuleNames(tenantDir: string): string[] {
  const dir = join(tenantDir, "action-modules");
  if (!existsSync(dir)) return [];

  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const metadataPath = join(dir, entry.name, "metadata.json");
      try {
        const metadata = JSON.parse(readFileSync(metadataPath, "utf-8")) as Record<
          string,
          unknown
        >;
        return typeof metadata.name === "string" ? metadata.name : entry.name;
      } catch {
        return entry.name;
      }
    });
}

// Offers every local action-module (if any) for this new Action to reference - skipped entirely
// when none exist locally yet, rather than asking a question with nothing to answer. A chosen
// module gets only `module_name` - no `module_version_number` - so push-time resolution
// (resolveActionModuleReferences.ts) picks up whichever version is currently latest, the same
// convention a cloned or hand-edited reference already follows.
export async function selectActionModules(
  tenantDir: string,
  prompts: PromptSession
): Promise<{ module_name: string }[]> {
  const localNames = localActionModuleNames(tenantDir);
  if (localNames.length === 0) return [];

  const wantsModules = await prompts.confirm(
    "Does this action use any local Action Modules?"
  );
  if (!wantsModules) return [];

  const chosenNames = await selectMultiple(
    prompts,
    "Which action module(s) does this action use?",
    localNames.map((name) => ({ label: name, value: name })),
    "Done choosing modules"
  );
  return chosenNames.map((module_name) => ({ module_name }));
}

// templateDir is optional - with none (no auth0-templates checkout, or the user picked "Blank"),
// `trigger` (required in that case - see handleAction's own prompt) supplies supported_triggers
// directly instead of reading it from a template's own metadata.json, and code.js is a minimal
// no-op stub for that trigger's real handler function name (see triggerHandlerName above) rather
// than a copied template file.
export function writeAction(
  templateDir: string | undefined,
  tenantDir: string,
  name: string,
  modules: { module_name: string }[] = [],
  trigger?: { id: string; version: string },
  // True when the caller wants this action live the moment it's imported, not left as an unbuilt
  // draft the way a standalone blank Action normally is (import never deploys on its own unless
  // the local record already says `all_changes_deployed: true` - see entityRegistry.ts's own
  // "actions" entry). Set by event-streams' own "generate a new blank Action" flow - an action
  // referenced as an event stream's destination needs to actually be deployed to do anything, so
  // leaving it as a draft the way the standalone Action flow does would just create a dead
  // reference. Only meaningful for the no-template branch below - a template's own metadata.json
  // already carries whatever deploy intent it was authored with.
  deployImmediately = false
): void {
  const actionsDir = join(tenantDir, "actions");
  const outputDir = join(actionsDir, name);
  const outputJsonPath = join(outputDir, "metadata.json");
  const outputCodePath = join(outputDir, "code.js");

  assert(!existsSync(outputDir), `Directory already exists: ${outputDir}`);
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

    const output = {
      ...metadata,
      name,
      // Only overrides the template's own `modules` (if it ever sets one) when the user actually
      // chose something here - an empty selection leaves whatever the template provided, if
      // anything, rather than erasing it.
      ...(modules.length > 0 ? { modules } : {}),
    };

    writeFileSync(outputJsonPath, JSON.stringify(output, null, 2) + "\n");
    copyFileSync(codePath, outputCodePath);
  } else {
    assert(trigger, "A trigger is required when generating an Action with no template.");
    const output = {
      name,
      supported_triggers: [trigger],
      ...(modules.length > 0 ? { modules } : {}),
      ...(deployImmediately ? { all_changes_deployed: true } : {}),
    };
    writeFileSync(outputJsonPath, JSON.stringify(output, null, 2) + "\n");
    writeFileSync(
      outputCodePath,
      `exports.${triggerHandlerName(trigger.id)} = async (event, api) => {\n};\n`
    );
  }

  console.log(`Created: ${outputJsonPath}`);
  console.log(`Created: ${outputCodePath}`);
}

// Offers the known trigger/version pairs (BLANK_ACTION_TRIGGERS) for a blank Action - there's no
// template metadata.json to read supported_triggers from, so this is the only way a blank
// Action's create payload is ever valid. Asked before the name prompt (see handleAction) so the
// name's own default can be built from it - deriveActionName's own "[Trigger] Subname" convention
// exists specifically to make an action's trigger legible from its local name alone, so a blank
// action should start from the same convention rather than an unrelated generic default.
async function selectBlankActionTrigger(
  prompts: PromptSession
): Promise<{ id: string; version: string }> {
  return prompts.select(
    "Which trigger does this action run on?",
    BLANK_ACTION_TRIGGERS.map((t) => ({
      label: `${triggerDisplayName(t.id)} (${t.id}, ${t.version})`,
      value: { id: t.id, version: t.version },
    }))
  );
}

// "[00]"/"Testing" are deliberately generic placeholders, not derived from anything - there's no
// template subname to borrow the way deriveActionName's own template-driven default has, so this
// is just an easy-to-rename starting point following the same "[Trigger] Subname" shape.
function buildBlankActionDefaultName(trigger: { id: string }): string {
  return `[${triggerDisplayName(trigger.id)}] [00] Testing`;
}

export async function handleAction(
  tenantDir: string,
  templateDir: string | undefined,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  // Blank mode asks for the trigger first, so the name prompt's own default can be built from it
  // (see buildBlankActionDefaultName) - the template path still derives its default from the
  // template directory name instead, so it has no need to ask anything before the name prompt.
  const trigger = templateDir ? undefined : await selectBlankActionTrigger(prompts);

  const defaultName = templateDir
    ? deriveActionName(templateDir)
    : buildBlankActionDefaultName(trigger!);
  const nameInput = await prompts.text(`Action name (default: ${defaultName})`);
  const name = nameInput || defaultName;
  assert(name, "An action name is required.");
  assert(isValidFilename(name), `Invalid name for a filename: "${name}"`);

  const modules = await selectActionModules(tenantDir, prompts);

  if (templateDir) {
    writeAction(templateDir, tenantDir, name, modules);
  } else {
    writeAction(undefined, tenantDir, name, modules, trigger);
  }

  const entity = findEntityDefinition("actions");
  if (!entity) throw new Error('"actions" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: name }];
}
