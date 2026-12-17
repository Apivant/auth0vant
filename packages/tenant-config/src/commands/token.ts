import { strict as assert } from "node:assert";
import { join } from "node:path";
import type { Command } from "commander";
import {
  createFileCache,
  getClientCredentialsToken,
  loadTenantEnvFile,
  PromptSession,
  readTenantEnv,
} from "auth0vant/packages/core/src/index.js";
import { resolveTenantDirectory } from "../bootstrapTenant.js";
import { resolveTenantDomain } from "../resolveTenantDomain.js";

interface TokenOptions {
  tenant?: string;
}

// Works for any tenant type (PULL/PUSH/DELETE) - printing a token isn't itself a write, so this
// doesn't gate on tenant_type the way bootstrapTenant does for push/watch/delete.
async function runToken(options: TokenOptions, prompts: PromptSession): Promise<void> {
  const tenantsRoot = join(process.cwd(), "tenants");
  const { tenantName, tenantDir } = await resolveTenantDirectory(
    tenantsRoot,
    prompts,
    options.tenant
  );

  // Loads the whole .env file into process.env, same as bootstrapTenant - consistent with every
  // other command in case anything downstream ends up reading an env var directly.
  loadTenantEnvFile(tenantDir);
  const env = await readTenantEnv(tenantDir);
  const domain = resolveTenantDomain(tenantDir);
  assert(
    domain,
    `Could not resolve a domain for tenant "${tenantName}" - checked resource-servers/ and ` +
      `.auth0vant.json. Run \`init\` first.`
  );
  assert(env.M2M_CLIENT_ID, `tenants/${tenantName}/.env is missing M2M_CLIENT_ID`);
  assert(
    env.M2M_CLIENT_SECRET,
    `tenants/${tenantName}/.env is missing M2M_CLIENT_SECRET`
  );

  // Same on-disk cache every other command reuses (tenants/<name>/.management-token.json) -
  // getClientCredentialsToken itself is already cache-aware: reads a still-valid cached token
  // straight off disk, otherwise fetches a fresh one and writes it back before returning.
  const cache = createFileCache(join(tenantDir, ".management-token.json"));
  const token = await getClientCredentialsToken(
    domain,
    env.M2M_CLIENT_ID,
    env.M2M_CLIENT_SECRET,
    { cache }
  );

  // Bare stdout, no chalk/step-prefix decoration - this command exists to be piped
  // (e.g. `curl -H "Authorization: Bearer $(demo token --tenant my-tenant)" ...`).
  console.log(token);
}

export function registerTokenCommand(program: Command): void {
  program
    .command("token")
    .description(
      "Print the management API token for a tenant - reuses the cached token in " +
        "tenants/<name>/.management-token.json if it's still valid, otherwise fetches a fresh " +
        "one and writes it to that cache."
    )
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .action(async (options: TokenOptions) => {
      const prompts = new PromptSession();
      try {
        await runToken(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
