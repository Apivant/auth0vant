import { loadTenantConfigFile, TENANT_CONFIG_FILENAME } from "../../tenantConfigFile.js";

export const TENANT_TAGS = ["dev", "stage", "prod"] as const;
export type TenantTag = (typeof TENANT_TAGS)[number];

// Accepts both the internal short form (TENANT_TAGS) and the longer, more readable form a tenant's
// .auth0vant.json is likely to use. Anything else (including the empty string) is not a tag -
// callers decide for themselves whether that's a no-op or a warning.
const LONG_FORM_TENANT_TAGS: Record<string, TenantTag> = {
  development: "dev",
  staging: "stage",
  production: "prod",
};

export function normalizeTenantTag(value: string): TenantTag | undefined {
  if ((TENANT_TAGS as readonly string[]).includes(value)) return value as TenantTag;
  return LONG_FORM_TENANT_TAGS[value];
}

// Reads straight off disk every call (loadTenantConfigFile does no caching of its own) so a
// tenant_tag edited mid-session - in either the tenant's own .auth0vant.json or the shared one -
// is picked up on the very next validate, not just the next time the whole process restarts.
export function resolveConfiguredTenantTag(
  tenantDir: string,
  tenantsRoot: string
): TenantTag | undefined {
  const raw = loadTenantConfigFile(tenantDir, tenantsRoot).tenant_tag;
  if (typeof raw !== "string") return undefined;

  const tag = normalizeTenantTag(raw);
  if (tag === undefined) {
    console.warn(
      `Warning: ${TENANT_CONFIG_FILENAME}'s "tenant_tag" value "${raw}" is not recognized. ` +
        `Expected dev, stage, prod (or development, staging, production).`
    );
  }
  return tag;
}
