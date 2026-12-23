import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { buildCrossReferenceMarker } from "../../crossReferenceMarkers.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import type { CreatedRecord } from "../offerToImportCreated.js";
import type { ResolvedClient } from "./clients.js";

interface ClientEntry {
  name: string;
  // Absent for a local client that hasn't been imported yet - a sibling this same generate run
  // created but hasn't pushed live (e.g. a Client + Grant pair bundled into the same Solution -
  // see solutions.ts). Still offered below - see handleGrant's own selection prompt, which writes
  // a cross-reference marker for one of these instead of a real client_id, resolved generically
  // once it's actually been imported (resolveCrossReferences.ts) - broadened the same way, and for
  // the same reason, as forms.ts's/flows.ts's own placeholder resolvers.
  client_id?: string;
}

function readClients(clientsDir: string): ClientEntry[] {
  return readdirSync(clientsDir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      const client = JSON.parse(readFileSync(join(clientsDir, f), "utf-8")) as Record<
        string,
        unknown
      >;
      if (typeof client.name !== "string") return [];
      return [
        {
          name: client.name,
          client_id: typeof client.client_id === "string" ? client.client_id : undefined,
        },
      ];
    });
}

interface ResourceServerEntry {
  name: string;
  identifier: string;
}

function readResourceServers(resourceServersDir: string): ResourceServerEntry[] {
  if (!existsSync(resourceServersDir)) return [];
  return readdirSync(resourceServersDir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      const api = JSON.parse(
        readFileSync(join(resourceServersDir, f), "utf-8")
      ) as Record<string, unknown>;
      if (typeof api.name !== "string" || typeof api.identifier !== "string") return [];
      return [{ name: api.name, identifier: api.identifier }];
    });
}

// Prompts for the target API's audience directly when there's no template to read it from - a
// local resource-servers file (if any exist) by name, or a free-text audience otherwise. The
// template path reads this from the chosen template's own `audience` field instead (with
// {{TENANT_DOMAIN}} substituted in) - see the caller below.
async function promptForAudience(
  tenantDir: string,
  prompts: PromptSession
): Promise<string> {
  const resourceServers = readResourceServers(join(tenantDir, "resource-servers"));
  if (resourceServers.length === 0) {
    const audience = await prompts.text("API identifier / audience for this grant");
    assert(audience, "An audience is required.");
    return audience;
  }

  const choice = await prompts.select<ResourceServerEntry | "__freeform__">(
    "Which API is this grant for?",
    [
      ...resourceServers.map((api) => ({
        label: `${api.name} (${api.identifier})`,
        value: api as ResourceServerEntry | "__freeform__",
      })),
      { label: "Enter an audience directly", value: "__freeform__" as const },
    ]
  );
  if (choice !== "__freeform__") return choice.identifier;

  const audience = await prompts.text("API identifier / audience for this grant");
  assert(audience, "An audience is required.");
  return audience;
}

// templateDir is optional - with none (no auth0-templates checkout, or the user picked "Blank"),
// the audience/scope come from promptForAudience/the two create/delete booleans directly instead
// of a template's own `audience`/`scope` fields, and the output filename is just
// "<client name>.json" (there's no template filename's own "Client Name" placeholder to
// substitute into).
export async function handleGrant(
  tenantDir: string,
  templateDir: string | undefined,
  tenantDomain: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const templateFileName = templateDir
    ? readdirSync(templateDir).filter((f) => f.endsWith(".json"))[0]
    : undefined;
  assert(
    !templateDir || templateFileName,
    "No template JSON found in template directory."
  );

  const clientsDir = join(tenantDir, "clients");
  assert(
    existsSync(clientsDir),
    "No clients directory found in tenant. Create a client first."
  );

  const clients = readClients(clientsDir);
  assert(clients.length > 0, "No local clients found. Generate or import one first.");

  const options = clients.map((c) => ({
    label: c.client_id ? `${c.name} (${c.client_id})` : `${c.name} (not yet imported)`,
    value: c,
  }));

  const selected = await prompts.select("Select a client:", options);
  const selectedClientId =
    selected.client_id ?? buildCrossReferenceMarker("clients", selected.name);

  const outputFileName = templateFileName
    ? templateFileName.replace("Client Name", selected.name)
    : `${selected.name}.json`;
  const grantsDir = join(tenantDir, "grants");
  const outputPath = join(grantsDir, outputFileName);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  const canCreateUsers = await prompts.confirm(
    "Should this app be able to create users?"
  );
  const canDeleteUsers = await prompts.confirm(
    "Should this app be able to delete users?"
  );

  let output: Record<string, unknown>;
  if (templateDir && templateFileName) {
    const template = JSON.parse(
      readFileSync(join(templateDir, templateFileName), "utf-8")
    ) as Record<string, unknown>;

    const removedScopes = new Set([
      ...(!canCreateUsers ? ["create:users"] : []),
      ...(!canDeleteUsers ? ["delete:users"] : []),
    ]);
    const scope = (template.scope as string[]).filter((s) => !removedScopes.has(s));

    output = {
      ...template,
      client_id: selectedClientId,
      audience: (template.audience as string).replace("{{TENANT_DOMAIN}}", tenantDomain),
      scope,
    };
  } else {
    const audience = await promptForAudience(tenantDir, prompts);
    const scope = [
      ...(canCreateUsers ? ["create:users"] : []),
      ...(canDeleteUsers ? ["delete:users"] : []),
    ];
    output = { client_id: selectedClientId, audience, scope };
  }

  if (!existsSync(grantsDir)) {
    mkdirSync(grantsDir, { recursive: true });
  }

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);

  const entity = findEntityDefinition("grants");
  if (!entity) throw new Error('"grants" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: outputFileName.replace(/\.json$/, "") }];
}

interface LocalGrant {
  client_id?: string;
  audience?: string;
  scope?: string[];
}

function readLocalGrants(grantsDir: string): LocalGrant[] {
  if (!existsSync(grantsDir)) return [];
  return readdirSync(grantsDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(grantsDir, f), "utf-8")) as LocalGrant);
}

// For a "Grant" Solution entry declaring `matchExisting: true` (see solutions.ts) - unlike
// handleGrant above (which always prompts for which client and lets the user trim
// create:users/delete:users scopes by hand), this is for a Grant already tied to one specific,
// already-resolved client (`forClient` in solution.json - see solutions.ts's own pairing of a
// Client entry with the Grant entry that follows it): offers every already-local grant for that
// exact client/audience that already covers the template's own scope, or creates a new one from
// the template verbatim (its own scope, not trimmed) if nothing matches. A not-yet-imported
// client (no real client_id yet - this same run just created it) can never have an existing grant
// to match against, so matching is skipped entirely in that case, straight to creating one.
export async function resolveOrCreateGrantForClient(
  templateDir: string,
  tenantDir: string,
  client: ResolvedClient,
  tenantDomain: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const templateFileName = readdirSync(templateDir).filter((f) => f.endsWith(".json"))[0];
  assert(
    templateFileName,
    `No template JSON found in template directory: ${templateDir}`
  );

  const template = JSON.parse(
    readFileSync(join(templateDir, templateFileName), "utf-8")
  ) as Record<string, unknown>;
  const audience = (template.audience as string).replace(
    "{{TENANT_DOMAIN}}",
    tenantDomain
  );
  const scope = (template.scope ?? []) as string[];

  if (client.client_id) {
    const matches = readLocalGrants(join(tenantDir, "grants")).filter(
      (grant) =>
        grant.client_id === client.client_id &&
        grant.audience === audience &&
        scope.every((s) => grant.scope?.includes(s))
    );
    if (matches.length > 0) {
      const useExisting = await prompts.confirm(
        `"${client.name}" already has a grant for "${audience}" covering this scope - use it ` +
          "instead of creating a new one?"
      );
      if (useExisting) {
        printStepDone(`Using existing grant for: ${client.name}`);
        return [];
      }
    }
  }

  const clientId = client.client_id ?? buildCrossReferenceMarker("clients", client.name);
  const outputFileName = templateFileName.replace("Client Name", client.name);
  const grantsDir = join(tenantDir, "grants");
  const outputPath = join(grantsDir, outputFileName);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  if (!existsSync(grantsDir)) {
    mkdirSync(grantsDir, { recursive: true });
  }

  const output = { ...template, client_id: clientId, audience, scope };
  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);

  const entity = findEntityDefinition("grants");
  if (!entity) throw new Error('"grants" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: outputFileName.replace(/\.json$/, "") }];
}
