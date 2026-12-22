import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export const TENANT_CONFIG_FILENAME = ".auth0vant.json";

type JsonObject = Record<string, unknown>;

// The "validate" key's shape, as read straight off disk - optional throughout, since a tenant's
// file might set none, some, or all of these. See skipConfig.ts's SkipConfig for the
// defaults-applied, fully-resolved version of this same data.
export interface TenantValidateConfig {
  skipCodes?: string[];
  skipInstances?: Record<string, string[]>;
  skipHardcodedValues?: string[];
  skipHardcodedVariable?: string[];
}

// The "push" key's shape - nested one level further by entity name (only "settings" exists
// today) rather than a flat push-wide key, since a future entity needing its own tenant-specific
// write-time override shouldn't have to pick a name that can't collide with "settings"'s own. See
// settingsFlagsConfig.ts for how "settings.unwritableFlags" is actually used.
export interface TenantPushConfig {
  settings?: {
    unwritableFlags?: string[];
  };
}

// The known top-level keys of a tenant's (merged, shared + tenant-specific) .auth0vant.json -
// not an exhaustive closed shape, since any command can land its own key here (see
// loadTenantConfigFile below), hence the index signature for anything not listed explicitly.
export interface TenantConfigFile {
  // This tenant's live Auth0 domain - see resolveTenantDomain.ts for why resource-servers/*.json
  // is actually checked first, with this as a fallback.
  domain?: string;
  // Environment this tenant represents (dev/stage/prod, or the longer development/staging/
  // production form - see validate/utils/tenantTag.ts's normalizeTenantTag). Read by `validate` to
  // scope environment-specific checks when --tenant-tag isn't passed on the CLI; see runValidate.ts.
  tenant_tag?: string;
  validate?: TenantValidateConfig;
  push?: TenantPushConfig;
  // Whether `pull` keeps a record's own "updated_at" in the JSON it writes to disk. Defaults to
  // false (stripped) since it bumps on every round-trip regardless of whether anything meaningful
  // actually changed, which otherwise shows up as unrelated noise in a PR diff. See
  // keepUpdatedAtConfig.ts.
  keepUpdatedAt?: boolean;
  [key: string]: unknown;
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Tenant-specific values win per key. Two plain objects at the same key are merged the same way
// one level deeper - so, for example, a tenant can override just validate.skipCodes while still
// inheriting the shared validate.skipInstances. Anything else (an array, a string, ...) is
// replaced wholesale rather than combined, so a tenant's skipCodes array fully replaces the
// shared one instead of appending to it.
export function mergeTenantConfig(shared: JsonObject, tenant: JsonObject): JsonObject {
  const merged: JsonObject = { ...shared };
  for (const [key, tenantValue] of Object.entries(tenant)) {
    const sharedValue = merged[key];
    merged[key] =
      isPlainObject(sharedValue) && isPlainObject(tenantValue)
        ? mergeTenantConfig(sharedValue, tenantValue)
        : tenantValue;
  }
  return merged;
}

// Missing or empty files are "no config here"; malformed JSON or a non-object top level is a
// warning, not a fatal error, matching this app's "warn, don't exit" pattern.
function readConfigFile(filePath: string): JsonObject {
  if (!existsSync(filePath)) return {};

  const raw = readFileSync(filePath, "utf-8").trim();
  if (raw === "") return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn(`Warning: ${filePath} is not valid JSON. Ignoring it.`);
    return {};
  }

  if (!isPlainObject(parsed)) {
    console.warn(`Warning: ${filePath} must be a JSON object. Ignoring it.`);
    return {};
  }

  return parsed;
}

// Reads both the tenant-specific and shared (one directory up - tenantsRoot, shared by every
// tenant) config files and merges them - see mergeTenantConfig for how keys combine. This is the
// single place every tool reads config from, so any command (not just validate) can land its own
// top-level key in the same file.
export function loadTenantConfigFile(
  tenantDir: string,
  tenantsRoot: string
): TenantConfigFile {
  const shared = readConfigFile(join(tenantsRoot, TENANT_CONFIG_FILENAME));
  const tenant = readConfigFile(join(tenantDir, TENANT_CONFIG_FILENAME));
  // The merge itself stays shape-agnostic (mergeTenantConfig works over any plain JSON object) -
  // this is the one place the result gets the specific shape callers actually expect. Nothing
  // here validates individual field types at runtime (e.g. that "domain" really is a string);
  // that stays each caller's job, same as before this had a real type.
  return mergeTenantConfig(shared, tenant) as TenantConfigFile;
}

// Sets one top-level key in a tenant's own .auth0vant.json (never the shared one at
// tenantsRoot), preserving whatever else is already in the file.
export async function writeTenantConfigValue(
  tenantDir: string,
  key: string,
  value: unknown
): Promise<void> {
  const filePath = join(tenantDir, TENANT_CONFIG_FILENAME);
  const updated = { ...readConfigFile(filePath), [key]: value };
  await writeFile(filePath, JSON.stringify(updated, null, 2) + "\n");
}
