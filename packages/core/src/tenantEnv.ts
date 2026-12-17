import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import dotenv from "dotenv";

export interface TenantEnv {
  TENANT_DOMAIN?: string;
  M2M_CLIENT_ID?: string;
  M2M_CLIENT_SECRET?: string;
}

export interface ExistingTenant {
  name: string;
  env: TenantEnv;
}

const ENV_KEYS: (keyof TenantEnv)[] = [
  "TENANT_DOMAIN",
  "M2M_CLIENT_ID",
  "M2M_CLIENT_SECRET",
];

function stripQuotes(value: string): string {
  const match = /^"(.*)"$/.exec(value.trim());
  return match ? match[1] : value.trim();
}

export function parseEnvValue(lines: string[], key: string): string | undefined {
  const pattern = new RegExp(`^${key}=(.*)$`);
  for (const line of lines) {
    const match = pattern.exec(line);
    if (match) return stripQuotes(match[1]);
  }
  return undefined;
}

// Replaces `key`'s line in place if it's already there, otherwise appends it - so writing one
// value never disturbs any other line already in the file.
export function setEnvValue(lines: string[], key: string, value: string): string[] {
  const serialized = `${key}="${value}"`;
  const pattern = new RegExp(`^${key}=`);
  const index = lines.findIndex((line) => pattern.test(line));
  if (index !== -1) {
    const updated = [...lines];
    updated[index] = serialized;
    return updated;
  }
  return [...lines, serialized];
}

async function readEnvLines(envPath: string): Promise<string[]> {
  let content: string;
  try {
    content = await readFile(envPath, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  const lines = content.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

async function writeEnvLines(envPath: string, lines: string[]): Promise<void> {
  await writeFile(envPath, lines.length > 0 ? lines.join("\n") + "\n" : "");
}

// Loads every value in tenants/<name>/.env into process.env - not just the fixed TenantEnv keys
// readTenantEnv parses, but anything a command further down might read directly off process.env
// (a CLIENT_ID_<id>_SECRET, SESSION_TRANSFER_SUBJECT_TOKEN_TYPE, ...). Never overrides a value
// already set there (e.g. from the shell), same as dotenv's own default.
export function loadTenantEnvFile(tenantDir: string): void {
  dotenv.config({ path: join(tenantDir, ".env"), quiet: true });
}

export async function readTenantEnv(tenantDir: string): Promise<TenantEnv> {
  const lines = await readEnvLines(join(tenantDir, ".env"));
  const env: TenantEnv = {};
  for (const key of ENV_KEYS) {
    const value = parseEnvValue(lines, key);
    if (value !== undefined) env[key] = value;
  }
  return env;
}

// Every key=value pair actually present in tenants/<name>/.env, not just the fixed TenantEnv keys
// readTenantEnv parses above - what a ##NAME## keyword placeholder (see
// packages/tenant-config/src/keywordPlaceholders.ts) is checked against, so a value only counts
// as loaded when this tenant's own .env genuinely sets it. Deliberately not loadTenantEnvFile's
// merged process.env - that would let an unrelated ambient shell variable of the same name
// silently satisfy the check even though this tenant's own .env never set it.
export async function readAllTenantEnvValues(
  tenantDir: string
): Promise<Record<string, string>> {
  const lines = await readEnvLines(join(tenantDir, ".env"));
  const values: Record<string, string> = {};
  for (const line of lines) {
    const match = /^([^=]+)=(.*)$/.exec(line);
    if (match) values[match[1]] = stripQuotes(match[2]);
  }
  return values;
}

export async function writeTenantEnvValue(
  tenantDir: string,
  // A plain string, not keyof TenantEnv - also used to write a ##NAME## placeholder's blank
  // stub (see cloneEntity.ts), which is never one of TenantEnv's own fixed keys.
  key: string,
  value: string
): Promise<void> {
  const envPath = join(tenantDir, ".env");
  const lines = await readEnvLines(envPath);
  await writeEnvLines(envPath, setEnvValue(lines, key, value));
}

// A tenant counts as configured once every value `init` collects is present. The client
// id/secret are only ever written after `init` has already verified them live against the
// tenant (see resolveClientCredentials in init.ts), so presence here implies they were valid at
// that time - not that they still are.
//
// Domain and tenant type are checked separately by the caller (see resolveTenantDomain and
// resolveTenantType in packages/tenant-config) rather than here, since both are resolved from
// disk (resource-servers/, .auth0vant.json) rather than from this env object.
export function isTenantConfigured(env: TenantEnv): boolean {
  return Boolean(env.M2M_CLIENT_ID && env.M2M_CLIENT_SECRET);
}

export async function listTenantDirectories(
  tenantsRoot: string
): Promise<ExistingTenant[]> {
  let entries;
  try {
    entries = await readdir(tenantsRoot, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  return Promise.all(
    names.map(async (name) => ({
      name,
      env: await readTenantEnv(join(tenantsRoot, name)),
    }))
  );
}
