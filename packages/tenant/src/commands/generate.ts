import { strict as assert } from "node:assert";
import { existsSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import process from "node:process";
import type { Command } from "commander";
import { PromptSession } from "auth0vant/packages/core/src/index.js";
import { resolveTenantDirectory } from "../bootstrapTenant.js";
import { handleActionModule } from "../generate/entity-handlers/actionModules.js";
import { handleAction } from "../generate/entity-handlers/actions.js";
import { handleClient } from "../generate/entity-handlers/clients.js";
import { handleCustomDomain } from "../generate/entity-handlers/customDomains.js";
import { handleEmailProvider } from "../generate/entity-handlers/emailProvider.js";
import { handleEmailTemplate } from "../generate/entity-handlers/emailTemplates.js";
import { handleErrorPage } from "../generate/entity-handlers/errorPage.js";
import { handleEventStream } from "../generate/entity-handlers/eventStreams.js";
import { handleFlow } from "../generate/entity-handlers/flows.js";
import { handleFlowVaultConnection } from "../generate/entity-handlers/flowVaultConnections.js";
import { handleForm } from "../generate/entity-handlers/forms.js";
import { handleGrant } from "../generate/entity-handlers/grants.js";
import { handleLogStream } from "../generate/entity-handlers/logStreams.js";
import { handlePhoneProvider } from "../generate/entity-handlers/phoneProvider.js";
import { handlePhoneTemplate } from "../generate/entity-handlers/phoneTemplates.js";
import { handlePromptPartial } from "../generate/entity-handlers/promptPartials.js";
import { handlePromptsText } from "../generate/entity-handlers/promptsText.js";
import { handleResourceServer } from "../generate/entity-handlers/resourceServers.js";
import { handleSolution } from "../generate/entity-handlers/solutions.js";
import { handleTokenExchangeProfile } from "../generate/entity-handlers/tokenExchangeProfiles.js";
import { handleUniversalLoginTemplate } from "../generate/entity-handlers/universalLoginTemplate.js";
import {
  offerToImportCreated,
  type CreatedRecord,
} from "../generate/offerToImportCreated.js";
import { getTemplateTypes, getTemplatesForType } from "../generate/templateSelection.js";
import { resolveTenantDomain } from "../resolveTenantDomain.js";

export interface GenerateOptions {
  tenant?: string;
  dir?: string;
  import: boolean;
  skipImport: boolean;
  blank: boolean;
}

// Every entity type with built-in defaults that work with no templates directory at all - each
// builds its own list of what to offer rather than one read purely from a template directory (see
// generate/entity-handlers/promptPartials.ts and universalLoginTemplate.ts). "Partial"/"Custom
// Text" are this picker's own internal values, unchanged - see TYPE_DISPLAY_LABELS below for why
// what's actually shown to the user differs from them now.
const BUILT_IN_TYPES = [
  "Partial",
  "Custom Text",
  "ULP Template",
  "Custom Domain (Auth0-managed)",
  "Error Page",
  "Email Template",
  "Email Provider",
  "Phone Template",
  "Phone Provider",
  "Vault Connection",
];

// Entity types that have a real, commonly-used "blank, no template" path (unlike BUILT_IN_TYPES,
// these still prefer a real external template when one's available - "blank" is the fallback, not
// the only option) - so these always appear in the type picker too, not just when
// getTemplateTypes(templateNames) happens to find a matching template directory. "Client" is
// deliberately excluded - a blank client needs app-type-specific fields and this project's own
// callback/logout/origin URL wiring (applyAppUrlsToClient), too complex to scaffold generically
// (confirmed with the user, 2026-12-14). "Event Stream" only ever builds an `action` destination
// either way, blank or templated - called out via its own displayed "(Action)" qualifier (both
// `webhook`/`eventbridge` are still fully pullable/pushable, just not something this flow builds
// interactively - see eventStreams.ts's own comment).
const BLANK_CAPABLE_TYPES = ["API", "Grant", "Action Module", "Action", "Event Stream"];

// This picker's own entity-type vocabulary is independent of entityRegistry.ts's own displayName
// (it lists scaffold-able "types", not pullable entities - "Solution"/"Token Exchange"/"Log
// Stream" have no registry entry at all). Every other type here does correspond 1:1 to a
// registered entity, so it's shown using that entity's own displayName (confirmed with the user
// 2026-12-23, so the same entity reads the same everywhere - this picker included - rather than
// drifting into its own wording). Only what's *displayed* changes here - the underlying `type`
// value used everywhere below (every `type === "..."` branch, and every `.split(" > ")[0] ===
// "..."` filter against a real template directory name) is left exactly as it was, since several
// of these values are also the literal prefix auth0-templates' own template directories use
// ("Partial > ...", "ULP Template > ...", "Action > ...", a separate, privately-cloned repo this
// project doesn't control) - renaming the value itself would silently stop matching those
// directories. "Custom Domain (Auth0-managed)"/"Event Stream (Action)" keep their own parenthetical
// qualifier appended to the entity's displayName, since it conveys real, otherwise-lost information
// (this flow only scaffolds the Auth0-managed custom domain type / the Action destination kind).
const TYPE_DISPLAY_LABELS: Record<string, string> = {
  "Partial": "Prompts - Partials",
  "Custom Text": "Prompts - Text",
  "ULP Template": "Universal Login Template",
  "Custom Domain (Auth0-managed)": "Custom Domains (Auth0-managed)",
  "Email Template": "Email Templates",
  "Phone Template": "Phone Templates",
  "Vault Connection": "Vault Connections",
  "Event Stream": "Event Streams (Action)",
  "API": "APIs",
  "Grant": "Client Grants",
  "Action Module": "Action Modules",
  "Action": "Actions",
  "Client": "Applications",
  "Flow": "Flows",
  "Form": "Forms",
};

function displayLabelForType(type: string): string {
  return TYPE_DISPLAY_LABELS[type] ?? type;
}

// Templates live in a separate, privately-cloned repo - this assumes it's checked out as a
// sibling of this project's own directory. --dir overrides that for a different checkout location.
// Returns undefined, rather than asserting, when the default location simply doesn't exist (no
// sibling repo checked out) - every type but the ones in BUILT_IN_TYPES still requires a real
// templates directory, just not up front before the entity-type picker even runs. An explicitly
// passed --dir that doesn't exist is still a real error, not a "no sibling repo" situation.
function resolveTemplatesDir(dirOption?: string): string | undefined {
  const templatesDir = dirOption
    ? resolve(process.cwd(), dirOption)
    : resolve(process.cwd(), "..", "auth0-templates", "templates");
  if (!existsSync(templatesDir)) {
    assert(!dirOption, `No templates directory found at: ${templatesDir}`);
    return undefined;
  }
  return templatesDir;
}

// Offers "Blank" alongside any real external templates for a BLANK_CAPABLE_TYPES type - returns
// undefined (blank) or the chosen template's absolute directory. No prompt at all when no
// templates exist for this type (nothing to choose between, just go blank), matching
// universalLoginTemplate.ts's own "built-in overridden only when a same-labeled external template
// exists" precedent, just inverted (blank is always offered here, never overridden). --blank
// (forceBlank) skips the picker entirely and goes straight to blank, without even checking for
// templates - for a scripted run that already knows it wants no template.
async function selectTemplateOrBlank(
  prompts: PromptSession,
  templatesDir: string | undefined,
  templateNames: string[],
  type: string,
  forceBlank: boolean
): Promise<string | undefined> {
  if (forceBlank) return undefined;

  const options = templatesDir ? getTemplatesForType(templateNames, type) : [];
  if (options.length === 0) return undefined;

  const choice = await prompts.select<string | undefined>("Select a template:", [
    { label: "Blank (no template)", value: undefined },
    ...options,
  ]);
  return choice ? join(templatesDir!, choice) : undefined;
}

// Exported so watch.ts's own "Generate" menu option can run the same flow against the tenant it's
// already watching, reusing its own PromptSession - see watch.ts's runGenerateMenu.
export async function runGenerate(
  options: GenerateOptions,
  prompts: PromptSession
): Promise<void> {
  assert(
    !(options.import && options.skipImport),
    "Pass either --import or --skip-import, not both."
  );

  const templatesDir = resolveTemplatesDir(options.dir);
  const templateNames = templatesDir
    ? readdirSync(templatesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map((entry) => entry.name)
    : [];
  if (templatesDir) {
    assert(templateNames.length > 0, `No templates found in ${templatesDir}`);
  }

  const tenantsRoot = join(process.cwd(), "tenants");
  const { tenantName, tenantDir } = await resolveTenantDirectory(
    tenantsRoot,
    prompts,
    options.tenant
  );

  const types = Array.from(
    new Set([
      ...BUILT_IN_TYPES,
      ...BLANK_CAPABLE_TYPES,
      ...getTemplateTypes(templateNames),
    ])
  ).sort((a, b) => displayLabelForType(a).localeCompare(displayLabelForType(b)));
  const type = await prompts.select(
    "Select an entity type:",
    types.map((type) => ({ label: displayLabelForType(type), value: type }))
  );

  let created: CreatedRecord[];

  if (type === "Partial") {
    const partialTemplateNames = templateNames.filter(
      (name) => name.split(" > ")[0] === "Partial"
    );
    created = await handlePromptPartial(
      tenantDir,
      templatesDir,
      partialTemplateNames,
      prompts
    );
  } else if (type === "Custom Text") {
    created = await handlePromptsText({ tenantsRoot, tenantName, tenantDir, prompts });
  } else if (type === "ULP Template") {
    const ulpTemplateNames = templateNames.filter(
      (name) => name.split(" > ")[0] === "ULP Template"
    );
    created = await handleUniversalLoginTemplate(
      tenantDir,
      templatesDir,
      ulpTemplateNames,
      prompts
    );
  } else if (type === "Custom Domain (Auth0-managed)") {
    created = await handleCustomDomain(tenantDir, prompts);
  } else if (type === "Error Page") {
    created = await handleErrorPage(tenantDir, prompts);
  } else if (type === "Email Template") {
    created = await handleEmailTemplate({ tenantsRoot, tenantName, tenantDir, prompts });
  } else if (type === "Email Provider") {
    created = await handleEmailProvider({ tenantsRoot, tenantName, tenantDir, prompts });
  } else if (type === "Phone Template") {
    created = await handlePhoneTemplate({ tenantsRoot, tenantName, tenantDir, prompts });
  } else if (type === "Phone Provider") {
    created = await handlePhoneProvider({ tenantsRoot, tenantName, tenantDir, prompts });
  } else if (type === "Vault Connection") {
    created = await handleFlowVaultConnection({ tenantDir, tenantName, prompts });
  } else if (type === "Event Stream") {
    const templateDir = await selectTemplateOrBlank(
      prompts,
      templatesDir,
      templateNames,
      type,
      options.blank
    );
    created = await handleEventStream({
      tenantsRoot,
      tenantName,
      tenantDir,
      templateDir,
      prompts,
    });
  } else if (type === "API") {
    const templateDir = await selectTemplateOrBlank(
      prompts,
      templatesDir,
      templateNames,
      type,
      options.blank
    );
    created = await handleResourceServer(tenantDir, templateDir, prompts);
  } else if (type === "Grant") {
    const templateDir = await selectTemplateOrBlank(
      prompts,
      templatesDir,
      templateNames,
      type,
      options.blank
    );
    created = await handleGrant(
      tenantDir,
      templateDir,
      resolveTenantDomain(tenantDir) ?? "",
      prompts
    );
  } else if (type === "Action Module") {
    const templateDir = await selectTemplateOrBlank(
      prompts,
      templatesDir,
      templateNames,
      type,
      options.blank
    );
    created = await handleActionModule(tenantDir, templateDir, prompts);
  } else if (type === "Action") {
    const actionTemplateNames = templateNames.filter(
      (name) => name.split(" > ")[0] === "Action"
    );
    created = await handleAction(
      tenantDir,
      templatesDir,
      actionTemplateNames,
      prompts,
      options.blank
    );
  } else {
    assert(templatesDir, `No templates directory found - "${type}" requires one.`);
    const selected = await prompts.select(
      "Select a template:",
      getTemplatesForType(templateNames, type)
    );
    const templateDir = join(templatesDir, selected);

    if (type === "Solution") {
      created = await handleSolution(templateDir, tenantDir, templatesDir, prompts);
    } else if (type === "Client") {
      created = await handleClient(templateDir, tenantDir, prompts);
    } else if (type === "Token Exchange") {
      created = await handleTokenExchangeProfile(templateDir, tenantDir, prompts);
    } else if (type === "Log Stream") {
      created = await handleLogStream(
        templateDir,
        tenantDir,
        basename(tenantDir),
        prompts
      );
    } else if (type === "Flow") {
      created = await handleFlow(templateDir, tenantDir, prompts);
    } else if (type === "Form") {
      created = await handleForm(templateDir, tenantDir, prompts);
    } else {
      assert(false, `No handler implemented for type: "${type}"`);
    }
  }

  // --skip-import always declines the offer without ever asking - for a scaffold-only scripted
  // run that never wants to be stopped with a question, the same way --import always accepts it.
  if (!options.skipImport) {
    await offerToImportCreated(
      tenantsRoot,
      tenantName,
      tenantDir,
      prompts,
      created,
      options.import
    );
  }
}

export function registerGenerateCommand(program: Command): void {
  program
    .command("generate")
    .description("Generate local tenant config files from a source directory.")
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .option("--dir <path>", "directory to read source templates from")
    .option(
      "--blank",
      "skip the template-vs-blank picker (API/Grant/Action Module/Action) and go straight " +
        "to the blank, no-template path",
      false
    )
    .option(
      "--import",
      "import whatever this run creates immediately, with no per-file confirmation prompt " +
        "(including declining any secret-placeholder-scaffold prompt - there's no way to " +
        "supply an env var name non-interactively)",
      false
    )
    .option(
      "--skip-import",
      "never offer to import what this run creates - skip that question entirely",
      false
    )
    .action(async (options: GenerateOptions) => {
      const prompts = new PromptSession();
      try {
        await runGenerate(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
