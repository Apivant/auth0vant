import { strict as assert } from "node:assert";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { ENTITY_REGISTRY, findEntityDefinition } from "../../entityRegistry.js";
import { resolveTenantDomain } from "../../resolveTenantDomain.js";
import type { CreatedRecord } from "../offerToImportCreated.js";
import { deriveActionName, writeAction } from "./actions.js";
import {
  deriveClientName,
  resolveOrCreateClient,
  writeClient,
  type ResolvedClient,
} from "./clients.js";
import { deriveFlowName, writeFlow } from "./flows.js";
import { deriveFormName, writeForm } from "./forms.js";
import { handleGrant, resolveOrCreateGrantForClient } from "./grants.js";

// A manifest entry's own entity type, mapped to the registered entity name
// orderEntitiesByDependency (commands/push.ts) and ENTITY_REGISTRY's own registration order
// already use as the one dependency order this project follows for a multi-entity-type run. An
// unrecognized type (handled by writeEntity's own "Skipping unknown entity type" branch below)
// sorts last - nothing to order it against. "Client" before "Grant" here isn't just alphabetical -
// it's what guarantees a Grant's own "forClient" (see resolveClientGrantPairing below) is always
// resolved by the time the Grant entry's own turn comes up.
const SOLUTION_ENTITY_NAMES: Record<string, string> = {
  Client: "clients",
  Grant: "grants",
  Action: "actions",
  Flow: "flows",
  Form: "forms",
};

// Where a manifest entry's own entity type sits in ENTITY_REGISTRY - what dependencyOrderIndex
// below sorts by, so e.g. the Form(s)/Flow(s) a solution's Action depends on
// (api.prompt.render(formId) via a "$$forms:..$$" cross-reference marker - see
// crossReferenceMarkers.ts/resolveCrossReferences.ts) are always written, and later offered for
// import (offerToImportCreated), before the Action itself - regardless of what order solution.json
// happens to list them in. Confirmed this session: solution.json's own listed order was NOT
// actually enforcing this (a real, live example - "Solution > Form > Testing" - has no manifest at
// all and would generate its Action before its Form, backwards, under the old directory-listing
// fallback). This reuses the one dependency order already proven in this codebase instead of
// inventing a second one.
function dependencyOrderIndex(templateName: string): number {
  const [type] = templateName.split(" > ");
  const entityName = type ? SOLUTION_ENTITY_NAMES[type] : undefined;
  const index = entityName ? ENTITY_REGISTRY.findIndex((e) => e.name === entityName) : -1;
  return index === -1 ? ENTITY_REGISTRY.length : index;
}

// A stable sort (standard per the JS spec, relied on here) - entries of the same type keep
// whatever relative order they were already given in, only the type-to-type ordering changes.
function sortByDependencyOrder<T>(entries: T[], templateName: (entry: T) => string): T[] {
  return [...entries].sort(
    (a, b) =>
      dependencyOrderIndex(templateName(a)) - dependencyOrderIndex(templateName(b))
  );
}

interface SolutionEntryOptions {
  name?: string;
  optional?: boolean;
  // Client/Grant only (2026-12-18) - "each component is still its own entity, with a fallback
  // shape" (the user's own framing, after an earlier combined "Requirement" design was rejected):
  // a Client entry declaring this searches the tenant's own already-imported clients for one of the
  // same shape (app_type/grant_types - see clients.ts's own resolveOrCreateClient) before falling
  // back to creating one from this same entry's own named template; a Grant entry declaring this
  // does the identical thing (matching on audience/scope - grants.ts's own
  // resolveOrCreateGrantForClient) for whichever Client entry "forClient" names. Neither field means
  // anything without matchExisting: true, and forClient is required when a Grant sets it.
  matchExisting?: boolean;
  forClient?: string;
}

type SolutionManifest = string[] | Record<string, SolutionEntryOptions | null>;

function readSolutionManifest(templateDir: string): SolutionManifest | undefined {
  const manifestPath = join(templateDir, "solution.json");
  if (!existsSync(manifestPath)) return undefined;
  return JSON.parse(readFileSync(manifestPath, "utf-8")) as SolutionManifest;
}

function manifestEntries(
  manifest: SolutionManifest
): [templateName: string, options: SolutionEntryOptions][] {
  if (Array.isArray(manifest)) {
    return manifest.map((templateName) => [templateName, {}]);
  }
  return Object.entries(manifest).map(([templateName, options]) => [
    templateName,
    options ?? {},
  ]);
}

// "Action", "Flow", "Form", "Client", and "Grant" all report a CreatedRecord now that all five are
// registered entities (see entityRegistry.ts).
async function writeEntity(
  templateName: string,
  templateDir: string,
  tenantDir: string,
  options: SolutionEntryOptions,
  prompts: PromptSession,
  // Every Client entry this same Solution run has already resolved (matched-existing or
  // newly-created), keyed by its own manifest entry name - what a later Grant entry's own
  // "forClient" looks itself up in. Mutated in place as Client entries are processed, read by Grant
  // entries - this is specifically *why* Client sorts before Grant (see SOLUTION_ENTITY_NAMES).
  resolvedClients: Map<string, ResolvedClient>
): Promise<CreatedRecord[]> {
  const [type] = templateName.split(" > ");
  const name =
    options.name ??
    (type === "Action"
      ? deriveActionName(templateDir)
      : type === "Flow"
        ? deriveFlowName(templateDir)
        : type === "Form"
          ? deriveFormName(templateDir)
          : type === "Client"
            ? deriveClientName(templateDir)
            : templateName);

  if (options.optional) {
    const create = await prompts.confirm(`Create "${name}"?`);
    if (!create) {
      console.log(`Skipping: "${name}"`);
      return [];
    }
  }

  if (type === "Action") {
    writeAction(templateDir, tenantDir, name);
    const entity = findEntityDefinition("actions");
    if (!entity) throw new Error('"actions" isn\'t registered in entityRegistry.ts');
    return [{ entity, baseFileName: name }];
  } else if (type === "Flow") {
    await writeFlow(templateDir, tenantDir, name, prompts);
    const entity = findEntityDefinition("flows");
    if (!entity) throw new Error('"flows" isn\'t registered in entityRegistry.ts');
    return [{ entity, baseFileName: name }];
  } else if (type === "Form") {
    await writeForm(templateDir, tenantDir, name, prompts);
    const entity = findEntityDefinition("forms");
    if (!entity) throw new Error('"forms" isn\'t registered in entityRegistry.ts');
    return [{ entity, baseFileName: name }];
  } else if (type === "Client") {
    if (!options.matchExisting) return writeClient(templateDir, tenantDir, name, prompts);
    const { created, client } = await resolveOrCreateClient(
      templateDir,
      tenantDir,
      name,
      prompts
    );
    resolvedClients.set(templateName, client);
    return created;
  } else if (type === "Grant") {
    const tenantDomain = resolveTenantDomain(tenantDir) ?? "";
    if (!options.matchExisting) {
      return handleGrant(tenantDir, templateDir, tenantDomain, prompts);
    }
    assert(
      options.forClient,
      `Grant "${templateName}" declares "matchExisting" but no "forClient" - name which Client ` +
        "entry this grant is for."
    );
    const client = resolvedClients.get(options.forClient);
    assert(
      client,
      `Grant "${templateName}"'s "forClient" ("${options.forClient}") hasn't been resolved yet - ` +
        "make sure that Client entry is listed in this same solution.json, with a matching name."
    );
    return resolveOrCreateGrantForClient(
      templateDir,
      tenantDir,
      client,
      tenantDomain,
      prompts
    );
  } else {
    console.log(`Skipping unknown entity type: "${templateName}"`);
  }
  return [];
}

export async function handleSolution(
  templateDir: string,
  tenantDir: string,
  templatesDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const manifest = readSolutionManifest(templateDir);
  const resolvedClients = new Map<string, ResolvedClient>();

  if (manifest) {
    const entries = sortByDependencyOrder(
      manifestEntries(manifest),
      ([templateName]) => templateName
    );

    const missing = entries
      .map(([templateName]) => templateName)
      .filter((templateName) => !existsSync(join(templatesDir, templateName)));

    assert(
      missing.length === 0,
      `Templates referenced in solution.json not found:\n${missing
        .map((templateName) => `  - ${templateName}`)
        .join("\n")}`
    );

    const created: CreatedRecord[] = [];
    for (const [templateName, options] of entries) {
      created.push(
        ...(await writeEntity(
          templateName,
          join(templatesDir, templateName),
          tenantDir,
          options,
          prompts,
          resolvedClients
        ))
      );
    }

    return created;
  }

  const subdirs = sortByDependencyOrder(
    readdirSync(templateDir, { withFileTypes: true }).filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith(".")
    ),
    (entry) => entry.name
  );

  const created: CreatedRecord[] = [];
  for (const subdir of subdirs) {
    created.push(
      ...(await writeEntity(
        subdir.name,
        join(templateDir, subdir.name),
        tenantDir,
        {},
        prompts,
        resolvedClients
      ))
    );
  }
  return created;
}
