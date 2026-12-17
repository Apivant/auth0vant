import process from "node:process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { confirmPrompt, selectPrompt } from "./selectPrompt.js";
import { isTenantType, type TenantType } from "./tenantType.js";
import { loadTenantEnvFile } from "./tenantEnv.js";

export interface TenantPaths {
  tenantDir: string;
  envFile: string;
  tenantType: TenantType;
}

export interface TenantPathsWithOptionalType {
  tenantDir: string;
  envFile: string;
  tenantType: TenantType | undefined;
}

const TENANTS_DIR = "./tenants";

// A tenant's own .auth0vant.json, read directly rather than through tenant-config's
// loadTenantConfigFile/resolveTenantDomain/resolveTenantType (which also check
// resource-servers/*.json for domain, and merge in a tenants-root-shared .auth0vant.json) - core
// can't import tenant-config without a circular package dependency, and this legacy selection
// flow only needs its own tenant's domain and tenant_type, not that whole priority order.
function readTenantConfigFile(tenantDir: string): Record<string, unknown> {
  try {
    const raw = readFileSync(join(tenantDir, ".auth0vant.json"), "utf-8");
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function readTenantDomainForPrompt(tenantDir: string): string | undefined {
  const domain = readTenantConfigFile(tenantDir).domain;
  return typeof domain === "string" ? domain : undefined;
}

export function parseTenantFlag(): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--tenant" && args[i + 1]) return args[i + 1];
    const match = args[i].match(/^--tenant=(.+)$/);
    if (match) return match[1];
  }
  return undefined;
}

function resolveTenantType(tenantDir: string, required: true): TenantType;
function resolveTenantType(tenantDir: string, required: false): TenantType | undefined;
function resolveTenantType(tenantDir: string, required: boolean): TenantType | undefined {
  const value = readTenantConfigFile(tenantDir).tenant_type;
  if (typeof value === "string" && isTenantType(value)) {
    return value;
  }
  if (!required && value === undefined) {
    return undefined;
  }
  console.error(
    `Missing or invalid "tenant_type" in ${tenantDir}/.auth0vant.json (expected "PUSH", ` +
      `"PULL", or "DELETE", got ${JSON.stringify(value)}).`
  );
  process.exit(1);
}

export async function selectTenant(options?: {
  requireTenantType?: true;
}): Promise<TenantPaths>;
export async function selectTenant(options: {
  requireTenantType: false;
}): Promise<TenantPathsWithOptionalType>;
export async function selectTenant(
  options: { requireTenantType?: boolean } = {}
): Promise<TenantPaths | TenantPathsWithOptionalType> {
  const requireTenantType = options.requireTenantType ?? true;
  const tenantOptions = readdirSync(TENANTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => ({ label: entry.name, value: entry.name }));

  if (tenantOptions.length === 0) {
    console.error(`No tenants found in ${TENANTS_DIR}`);
    process.exit(1);
  }

  const tenantFlag = parseTenantFlag();

  let tenantName: string;

  if (tenantOptions.length === 1 && !tenantFlag) {
    tenantName = tenantOptions[0].value;
  } else if (tenantFlag) {
    const match = tenantOptions.find((o) => o.value === tenantFlag);
    if (!match) {
      console.error(`No tenant directory found matching "--tenant ${tenantFlag}"`);
      process.exit(1);
    }
    tenantName = match.value;
  } else {
    tenantName = await selectPrompt("Select a tenant:", tenantOptions);
  }

  const tenantDir = `${TENANTS_DIR}/${tenantName}`;
  const envFile = `${tenantDir}/.env`;

  loadTenantEnvFile(tenantDir);

  const tenantType = requireTenantType
    ? resolveTenantType(tenantDir, true)
    : resolveTenantType(tenantDir, false);

  if (!tenantFlag && tenantOptions.length > 1) {
    const domain = readTenantDomainForPrompt(tenantDir);
    const confirmed = await confirmPrompt(
      `Target: ${tenantName} (${domain ?? "no domain configured"})\nContinue?`
    );

    if (!confirmed) {
      console.log("Aborted.");
      process.exit(0);
    }
  }

  return { tenantDir, envFile, tenantType };
}
