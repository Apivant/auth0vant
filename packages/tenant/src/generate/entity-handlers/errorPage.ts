import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import {
  loadProjectConfig,
  printStepDone,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

const here = dirname(fileURLToPath(import.meta.url));

// Bundled starter content, same reasoning as universalLoginTemplate.ts's own "Starter" - works
// with no templates directory checked out at all.
const BUILT_IN_STARTER_PATH = join(here, "errorPage.liquid");

type ErrorPageMode = "html" | "url";

async function localRecordExists(
  tenantDir: string,
  entity: EntityDefinition
): Promise<boolean> {
  try {
    await readEntityRecord(tenantDir, entity, "error-page");
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw err;
  }
}

// Singleton + codeField entities store their sidecar flat in the entity's own directory (see
// localEntityFiles.ts's recordDirectory) - "pages/error-page.liquid" for this entity
// (codeSidecarBaseName overrides the usual codeField-named convention - see its own doc comment
// in entityRegistry.ts). Not exported from localEntityFiles.ts itself, so derived here the same
// way that module's own private codeSidecarFileName does.
function sidecarPath(tenantDir: string, entity: EntityDefinition): string {
  return join(
    tenantDir,
    entity.name,
    `${entity.codeSidecarBaseName ?? entity.codeField}${entity.codeFileExtension ?? ".js"}`
  );
}

// Returns [] unconditionally - "pages" is a singleton with no create() (see entityRegistry.ts),
// so there's never anything for import to do with it; offerToImportCreated filters these out
// itself too, but there's no point reporting an entry that could never be importable in the first
// place.
export async function handleErrorPage(
  tenantDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const entity = findEntityDefinition("pages");
  if (!entity) throw new Error('"pages" isn\'t registered in entityRegistry.ts');

  const mode = await prompts.select<ErrorPageMode>("Error page mode:", [
    { label: "Liquid/HTML template (stored locally, Auth0 renders it)", value: "html" },
    { label: "Redirect URL (this project's own /error-page route)", value: "url" },
  ]);

  if (await localRecordExists(tenantDir, entity)) {
    const overwrite = await prompts.confirm(
      `"${entity.name}/error-page.json" already exists - overwrite?`
    );
    if (!overwrite) {
      console.log("Cancelled.");
      return [];
    }
  }

  if (mode === "html") {
    const filePath = await writeEntityRecord(tenantDir, entity, {
      show_log_link: true,
      html: readFileSync(BUILT_IN_STARTER_PATH, "utf-8"),
    });
    printStepDone(`Created ${filePath}`);
    return [];
  }

  // URL mode never stores "url" itself - errorPageUrlResolver.ts's applyErrorPageMode (this
  // entity's beforeUpdate) recomputes it fresh from .auth0vant.json's deployed_app_base_url on
  // every push, same reasoning as that file's own comments. A prior HTML-mode generate/pull may
  // have left pages/error-page.liquid behind - writeEntityRecord doesn't delete a stale sidecar
  // on its own (it only writes one, never removes one - see localEntityFiles.ts), so it's removed
  // here explicitly; leaving it would silently keep this record in HTML mode regardless of the
  // choice just made, since mode is signaled purely by whether that file exists.
  const stalePath = sidecarPath(tenantDir, entity);
  if (existsSync(stalePath)) rmSync(stalePath);

  const filePath = await writeEntityRecord(tenantDir, entity, { show_log_link: true });
  printStepDone(`Created ${filePath}`);

  const { deployedAppBaseUrl } = loadProjectConfig(process.cwd());
  if (deployedAppBaseUrl) {
    console.log(
      `error_page.url will be set to ${deployedAppBaseUrl}/error-page on push.`
    );
  } else {
    console.log(
      'Note: no "deployed_app_base_url" is configured in .auth0vant.json yet - set one before ' +
        "pushing this entity, or error_page.url can't be derived."
    );
  }
  return [];
}
