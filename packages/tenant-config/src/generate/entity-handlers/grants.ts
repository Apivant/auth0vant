import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

interface ClientEntry {
  name: string;
  client_id: string;
}

function readClients(clientsDir: string): ClientEntry[] {
  return readdirSync(clientsDir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      const client = JSON.parse(readFileSync(join(clientsDir, f), "utf-8")) as Record<
        string,
        unknown
      >;
      if (typeof client.name !== "string" || typeof client.client_id !== "string")
        return [];
      return [{ name: client.name, client_id: client.client_id }];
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
  assert(clients.length > 0, "No clients with a client_id found. Import a client first.");

  const options = clients.map((c) => ({
    label: `${c.name} (${c.client_id})`,
    value: c,
  }));

  const selected = await prompts.select("Select a client:", options);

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
      client_id: selected.client_id,
      audience: (template.audience as string).replace("{{TENANT_DOMAIN}}", tenantDomain),
      scope,
    };
  } else {
    const audience = await promptForAudience(tenantDir, prompts);
    const scope = [
      ...(canCreateUsers ? ["create:users"] : []),
      ...(canDeleteUsers ? ["delete:users"] : []),
    ];
    output = { client_id: selected.client_id, audience, scope };
  }

  if (!existsSync(grantsDir)) {
    mkdirSync(grantsDir, { recursive: true });
  }

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  console.log(`\nCreated: ${outputPath}`);

  const entity = findEntityDefinition("grants");
  if (!entity) throw new Error('"grants" isn\'t registered in entityRegistry.ts');
  return [{ entity, baseFileName: outputFileName.replace(/\.json$/, "") }];
}
