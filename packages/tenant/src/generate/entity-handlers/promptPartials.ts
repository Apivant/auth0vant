import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// One entry per screen a partial can target - most of the fixed 10 prompts
// (`/prompts/{prompt}/partials` only supports these, see promptPartialsEntity.ts) double as their
// own screen name; login-passwordless and passkeys each split into two sub-screens instead.
const PARTIAL_SCREENS = [
  { prompt: "login", screen: "login", label: "Login" },
  { prompt: "login-id", screen: "login-id", label: "Login ID" },
  { prompt: "login-password", screen: "login-password", label: "Login Password" },
  { prompt: "signup", screen: "signup", label: "Signup" },
  { prompt: "signup-id", screen: "signup-id", label: "Signup ID" },
  { prompt: "signup-password", screen: "signup-password", label: "Signup Password" },
  {
    prompt: "customized-consent",
    screen: "customized-consent",
    label: "Customized Consent",
  },
  { prompt: "confirmation", screen: "confirmation", label: "Confirmation" },
  {
    prompt: "login-passwordless",
    screen: "login-passwordless-sms-otp",
    label: "Login Passwordless (SMS OTP)",
  },
  {
    prompt: "login-passwordless",
    screen: "login-passwordless-email-code",
    label: "Login Passwordless (Email Code)",
  },
  { prompt: "passkeys", screen: "passkeys-enrollment", label: "Passkeys Enrollment" },
  {
    prompt: "passkeys",
    screen: "passkeys-enrollment-local",
    label: "Passkeys Enrollment (Local)",
  },
] as const;

// The six insertion points Auth0 supports for a custom partial - confirmed via
// auth0-deploy-cli's own `customPartialsInsertionPoints`. There's no built-in content for any of
// these (nothing generic to say that isn't better written by hand) - picking one just creates an
// empty file at the right place, ready to edit.
const PARTIAL_INSERTION_POINTS = [
  { name: "form-content-start", label: "Form content start" },
  { name: "form-content-end", label: "Form content end" },
  { name: "form-footer-start", label: "Form footer start" },
  { name: "form-footer-end", label: "Form footer end" },
  { name: "secondary-actions-start", label: "Secondary actions start" },
  { name: "secondary-actions-end", label: "Secondary actions end" },
] as const;

type PartialScreen = (typeof PARTIAL_SCREENS)[number];

type PartialOption =
  | { kind: "built-in"; insertionPoint: string; label: string }
  | { kind: "external"; templateDirName: string; label: string };

// Every external "Partial > <Screen label> > <name>" template directory whose screen segment
// matches - these bundle one or more real `<insertion-point>.liquid` files together (the
// auth0-templates convention already in use, e.g. "Partial > Signup > Required fields"), unlike a
// built-in, which is always exactly one empty file.
function externalBundlesForScreen(
  partialTemplateNames: readonly string[],
  screen: PartialScreen
): { templateDirName: string; label: string }[] {
  const prefix = `Partial > ${screen.label} > `;
  return partialTemplateNames
    .filter((name) => name.startsWith(prefix))
    .map((name) => ({ templateDirName: name, label: name.slice(prefix.length) }));
}

// A same-named external bundle overrides the matching built-in insertion point rather than the
// two showing up as separate, confusing picks - the external one is the more deliberate,
// hand-authored choice.
function optionsForScreen(
  templatesDir: string | undefined,
  partialTemplateNames: readonly string[],
  screen: PartialScreen
): PartialOption[] {
  const external: PartialOption[] = templatesDir
    ? externalBundlesForScreen(partialTemplateNames, screen).map((bundle) => ({
        kind: "external",
        templateDirName: bundle.templateDirName,
        label: bundle.label,
      }))
    : [];
  const externalLabels = new Set(external.map((option) => option.label));

  const builtIn: PartialOption[] = PARTIAL_INSERTION_POINTS.filter(
    (point) => !externalLabels.has(point.label)
  ).map((point) => ({
    kind: "built-in",
    insertionPoint: point.name,
    label: point.label,
  }));

  return [...builtIn, ...external];
}

// What ends up written for the chosen option - one empty file for a built-in insertion point, or
// every `.liquid` file an external bundle directory contains (named by its own file basename, not
// necessarily matching any of PARTIAL_INSERTION_POINTS - an external bundle can target whatever
// insertion point its own filename says).
function filesForOption(
  templatesDir: string | undefined,
  option: PartialOption
): { insertionPoint: string; content: string }[] {
  if (option.kind === "built-in") {
    return [{ insertionPoint: option.insertionPoint, content: "" }];
  }

  const bundleDir = join(templatesDir!, option.templateDirName);
  return readdirSync(bundleDir)
    .filter((fileName) => fileName.endsWith(".liquid"))
    .map((fileName) => ({
      insertionPoint: fileName.slice(0, -".liquid".length),
      content: readFileSync(join(bundleDir, fileName), "utf-8"),
    }));
}

// Reads whatever's already local for this prompt, or starts a fresh record if this is the first
// partial ever generated for it - unlike every other generate entity type, a partial is one leaf
// added to a record that's shared across every partial generated for the same prompt, not a
// brand-new standalone file each run.
async function readExistingPromptRecord(
  tenantDir: string,
  entity: EntityDefinition,
  promptId: string
): Promise<Record<string, unknown>> {
  try {
    return await readEntityRecord(tenantDir, entity, promptId);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { id: promptId };
    throw err;
  }
}

// Returns [] unconditionally - "prompts-partials" has no create() (it's a merge-into-an-existing-
// record operation, not a new standalone record), so there's never anything for import to do with
// it.
export async function handlePromptPartial(
  tenantDir: string,
  templatesDir: string | undefined,
  partialTemplateNames: readonly string[],
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const entity = findEntityDefinition("prompts-partials");
  if (!entity)
    throw new Error('"prompts-partials" isn\'t registered in entityRegistry.ts');

  const screen = await prompts.select(
    "Select a screen:",
    PARTIAL_SCREENS.map((option) => ({ label: option.label, value: option }))
  );

  const options = optionsForScreen(templatesDir, partialTemplateNames, screen);
  const choice = await prompts.select(
    `Select what to generate for "${screen.label}":`,
    options.map((option) => ({ label: option.label, value: option }))
  );

  const existing = await readExistingPromptRecord(tenantDir, entity, screen.prompt);
  const screenRecord: Record<string, string> = {
    ...((existing[screen.screen] as Record<string, string> | undefined) ?? {}),
  };

  for (const file of filesForOption(templatesDir, choice)) {
    const target = `${entity.name}/${screen.prompt}/${screen.screen}/${file.insertionPoint}.liquid`;
    if (screenRecord[file.insertionPoint] !== undefined) {
      const overwrite = await prompts.confirm(
        `"${target}" already has content - overwrite?`
      );
      if (!overwrite) continue;
    }
    screenRecord[file.insertionPoint] = file.content;
  }

  const filePath = await writeEntityRecord(
    tenantDir,
    entity,
    { ...existing, [screen.screen]: screenRecord },
    screen.prompt
  );
  printStepDone(`Updated: ${filePath}`);
  return [];
}
