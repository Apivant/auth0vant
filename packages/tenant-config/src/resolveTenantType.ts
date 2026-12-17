import { dirname } from "node:path";
import {
  isTenantType,
  type TenantType,
} from "auth0vant/packages/core/src/index.js";
import { loadTenantConfigFile } from "./tenantConfigFile.js";

// The single place every command resolves a tenant's type from its checked-in config - a
// tenant's own .auth0vant.json "tenant_type" key, same file (and same merge-with-the-shared-one
// behavior) resolveTenantDomain reads "domain" from. Unlike domain, there's no other source to
// fall back to (no resource-servers equivalent) - undefined just means not configured yet.
export function resolveTenantType(tenantDir: string): TenantType | undefined {
  const value = loadTenantConfigFile(tenantDir, dirname(tenantDir)).tenant_type;
  return typeof value === "string" && isTenantType(value) ? value : undefined;
}
