import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../bootstrapTenant.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "../entityRegistry.js";
import { runImportPreflightChecks } from "../importPreflight.js";
import { importSingleFile } from "../pushEntity.js";
import { reconcileActionTriggerBindings } from "../reconcileTriggerBindings.js";

// What a generate handler reports back for each local record it actually wrote this run - never
// what it merely touched/merged into (prompts-partials, prompts-text, pages, branding-ulp all
// return no entries at all, since none of them has entity.create - see offerToImportCreated's own
// filter below). Exported from here (not entityRegistry.ts) since it's specifically about a
// generate run's own result, not a property of EntityDefinition itself.
export interface CreatedRecord {
  entity: EntityDefinition;
  baseFileName: string;
}

// Offers to import (entity.create) each just-created record that's actually importable - skips
// anything whose entity has no create() at all (a singleton, or a collection with update-only
// support) without asking, since there's nothing "import" could ever do with it. Never sweeps in
// other, unrelated new files this tenant might already have lying around (see push --import for
// that) - only exactly what this generate run just wrote.
//
// generate is otherwise entirely file-only (see commands/generate.ts's own README section) -
// bootstrapTenant (and the live API call it enables) only ever runs here, lazily, the first time
// the user actually confirms an import, and the resulting client is reused for the rest of this
// same run rather than re-authenticating per file.
export async function offerToImportCreated(
  tenantsRoot: string,
  tenantName: string,
  tenantDir: string,
  prompts: PromptSession,
  created: CreatedRecord[],
  // --import (see commands/generate.ts's own registerGenerateCommand) - skips the per-file
  // confirm and imports everything importable automatically, for scripted/non-interactive use.
  // Also passed through to runImportPreflightChecks as autoDecline - there's no way to supply an
  // env var name non-interactively, so "don't ask" can only mean "don't scaffold."
  autoConfirm = false
): Promise<void> {
  const importable = created.filter((record) => record.entity.create);
  if (importable.length === 0) return;

  let api: Auth0ManagementApiClient | undefined;
  for (const { entity, baseFileName } of importable) {
    const doImport =
      autoConfirm ||
      (await prompts.confirm(`Import "${entity.name}/${baseFileName}" now?`));
    if (!doImport) continue;

    const ready = await runImportPreflightChecks(
      prompts,
      tenantDir,
      tenantName,
      entity,
      baseFileName,
      autoConfirm
    );
    if (!ready) {
      console.log(
        `Skipped "${entity.name}/${baseFileName}" - fill in the env var(s) noted above, then ` +
          "run `push --import` once they're set."
      );
      continue;
    }

    if (!api) {
      ({ api } = await bootstrapTenant(tenantsRoot, prompts, tenantName, {
        requireWriteAccess: true,
      }));
    }
    const { filePath, published } = await importSingleFile(
      api,
      tenantDir,
      entity,
      baseFileName
    );
    printStepDone(`Imported ${filePath}`);

    // A newly imported Action always deploys (see entityRegistry.ts's own "actions" entry), so
    // `published` is set here for every one of them, not just a template that happened to set
    // `all_changes_deployed` itself - this is what lets generate -> import -> bind-to-trigger
    // happen in one run instead of leaving a freshly-deployed Action unbound until a later `push`.
    if (entity.name === "actions" && published) {
      await reconcileActionTriggerBindings(api, tenantDir, prompts, baseFileName, {
        skipConfirm: autoConfirm,
      });
    }
  }
}
