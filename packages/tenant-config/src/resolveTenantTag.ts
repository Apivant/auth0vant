import { dirname } from "node:path";
import { loadTenantConfigFile } from "./tenantConfigFile.js";

// The single place every command resolves a tenant's raw tenant_tag from its checked-in config -
// the same .auth0vant.json key runValidate.ts reads (there, normalized to dev/stage/prod via
// validate/utils/tenantTag.ts's normalizeTenantTag). This returns it exactly as it's stored, with
// no normalization - a report just wants to show whatever's actually on disk, not validate it.
export function resolveTenantTag(tenantDir: string): string | undefined {
  const value = loadTenantConfigFile(tenantDir, dirname(tenantDir)).tenant_tag;
  return typeof value === "string" && value !== "" ? value : undefined;
}
