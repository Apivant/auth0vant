import { dirname } from "node:path";
import { loadTenantConfigFile, TENANT_CONFIG_FILENAME } from "./tenantConfigFile.js";

// .auth0vant.json's "keepUpdatedAt" - merged tenant-over-shared same as every other key here (see
// tenantConfigFile.ts). Defaults to false: most tenants would rather not see "updated_at" bump in
// a PR diff on every pull with no real config change behind it, so it's stripped from pulled
// records unless a tenant opts back in.
export function resolveKeepUpdatedAt(tenantDir: string): boolean {
  const tenantsRoot = dirname(tenantDir);
  const { keepUpdatedAt } = loadTenantConfigFile(tenantDir, tenantsRoot);
  if (keepUpdatedAt === undefined) return false;

  if (typeof keepUpdatedAt !== "boolean") {
    console.warn(
      `Warning: ${TENANT_CONFIG_FILENAME}'s "keepUpdatedAt" must be a boolean. Ignoring it.`
    );
    return false;
  }

  return keepUpdatedAt;
}
