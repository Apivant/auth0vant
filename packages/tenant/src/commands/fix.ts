import { strict as assert } from "node:assert";
import { join } from "node:path";
import process from "node:process";
import type { Command } from "commander";
import {
  loadProjectConfig,
  loadTenantEnvFile,
  PromptSession,
  printStepDone,
  printStepInfo,
  readTenantEnv,
} from "auth0vant/packages/core/src/index.js";
import type { Auth0Client } from "auth0vant/packages/app/src/types.js";
import { resolveTenantDirectory } from "../bootstrapTenant.js";
import { resolveBaseUrl } from "../clientUrls.js";
import { findEntityDefinition } from "../entityRegistry.js";
import { fixClientGrantScopes } from "../fixClientGrantScopes.js";
import { applyAppUrlsFix } from "../fix/fixes/appUrls.js";
import {
  localFileNames,
  readEntityRecord,
  writeEntityRecord,
} from "../localEntityFiles.js";
import { resolveTenantDomain } from "../resolveTenantDomain.js";
import { resolveTenantType } from "../resolveTenantType.js";

interface FixAppUrlsOptions {
  tenant?: string;
}

async function runAppUrlsFix(
  options: FixAppUrlsOptions,
  prompts: PromptSession
): Promise<void> {
  const tenantsRoot = join(process.cwd(), "tenants");
  const { tenantDir } = await resolveTenantDirectory(
    tenantsRoot,
    prompts,
    options.tenant
  );

  // local_app_port/deployed_app_base_url are project-wide (one running app, however many
  // tenants) - read from the project's own root .auth0vant.json, not this tenant's, same as
  // entityRegistry.ts's clients.afterCreate and the running app's own startup check
  // (createApp.ts). The tenant selected above only decides which clients get fixed.
  const { localAppPort, deployedAppBaseUrl } = loadProjectConfig(process.cwd());
  const baseUrl = resolveBaseUrl(process.env, localAppPort);

  const clients = findEntityDefinition("clients");
  assert(clients, "No clients entity registered.");

  const baseFileNames = await localFileNames(tenantDir, clients);
  if (baseFileNames.length === 0) {
    printStepInfo("No local clients to fix - nothing in tenants/<tenant>/clients/ yet.");
    return;
  }

  let changedCount = 0;
  for (const baseFileName of baseFileNames) {
    const client = (await readEntityRecord(
      tenantDir,
      clients,
      baseFileName
    )) as Auth0Client;

    if (!client.client_id) {
      printStepInfo(
        `Skipping (no client_id yet - not pushed): clients/${baseFileName}.json`
      );
      continue;
    }

    const { updated, changed } = applyAppUrlsFix(client, baseUrl, deployedAppBaseUrl);

    if (!changed) {
      printStepInfo(`Already up to date: clients/${baseFileName}.json`);
      continue;
    }

    await writeEntityRecord(tenantDir, clients, updated, baseFileName);
    changedCount++;
    printStepDone(`Fixed: clients/${baseFileName}.json`);
  }

  console.log();
  if (changedCount === 0) {
    printStepInfo("Every client already has its app URLs.");
    return;
  }
  printStepInfo(
    `Updated ${changedCount} client file${changedCount === 1 ? "" : "s"} - run ` +
      "`demo push` to deploy."
  );
}

interface FixClientGrantScopesOptions {
  tenant?: string;
}

async function runClientGrantScopesFix(
  options: FixClientGrantScopesOptions,
  prompts: PromptSession
): Promise<void> {
  const tenantsRoot = join(process.cwd(), "tenants");
  const { tenantName, tenantDir } = await resolveTenantDirectory(
    tenantsRoot,
    prompts,
    options.tenant
  );

  loadTenantEnvFile(tenantDir);
  const env = await readTenantEnv(tenantDir);
  const domain = resolveTenantDomain(tenantDir);
  assert(
    domain,
    `Could not resolve a domain for tenant "${tenantName}" - run \`init\` first.`
  );
  assert(env.M2M_CLIENT_ID, `tenants/${tenantName}/.env is missing M2M_CLIENT_ID`);
  assert(
    env.M2M_CLIENT_SECRET,
    `tenants/${tenantName}/.env is missing M2M_CLIENT_SECRET`
  );

  const tenantType = resolveTenantType(tenantDir);
  assert(
    tenantType,
    `tenants/${tenantName}/.auth0vant.json is missing or has an invalid "tenant_type" - run ` +
      "`init` first."
  );

  await fixClientGrantScopes({
    domain,
    clientId: env.M2M_CLIENT_ID,
    clientSecret: env.M2M_CLIENT_SECRET,
    tenantType,
    prompts,
    tenantDir,
  });
}

interface FixMenuOptions {
  tenant?: string;
}

// The bare `fix` fallback when no subcommand was given - same "prompt for what to run" pattern as
// delete.ts's promptAndDelete.
async function promptAndRunFix(
  options: FixMenuOptions,
  prompts: PromptSession
): Promise<void> {
  const fixType = await prompts.select<"app-urls" | "client-grant-scopes">(
    "Which fix do you want to run?",
    [
      {
        label:
          "app-urls - add this app's dev/deployed callback, logout, and origin URLs to local clients",
        value: "app-urls",
      },
      {
        label:
          "client-grant-scopes - fix the M2M application's client grant scopes on the tenant",
        value: "client-grant-scopes",
      },
    ]
  );

  if (fixType === "app-urls") {
    await runAppUrlsFix(options, prompts);
    return;
  }
  await runClientGrantScopesFix(options, prompts);
}

export function registerFixCommand(program: Command): void {
  const fix = program
    .command("fix")
    .description(
      "Apply a targeted fix to a tenant - most subcommands only touch local config files " +
        "(run `demo push` after to deploy); `client-grant-scopes` is the one exception and " +
        "calls the Auth0 Management API directly. Run with no subcommand for a menu."
    )
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .action(async (options: FixMenuOptions) => {
      const prompts = new PromptSession();
      try {
        await promptAndRunFix(options, prompts);
      } finally {
        prompts.close();
      }
    });

  fix
    .command("app-urls")
    .description(
      "Add this app's dev (and deployed, if configured) callback/logout/origin URLs to " +
        "every local client that's missing them."
    )
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .action(async (options: FixAppUrlsOptions) => {
      const prompts = new PromptSession();
      try {
        await runAppUrlsFix(options, prompts);
      } finally {
        prompts.close();
      }
    });

  fix
    .command("client-grant-scopes")
    .description(
      "Check this tenant's M2M application's client grant has the scopes this tool needs for " +
        "this tenant's type and every entity it manages, and fix it (adding what's missing, " +
        "removing what's not) - the same check `init` runs automatically. Calls the Auth0 " +
        "Management API directly; nothing to `push` afterward."
    )
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .action(async (options: FixClientGrantScopesOptions) => {
      const prompts = new PromptSession();
      try {
        await runClientGrantScopesFix(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
