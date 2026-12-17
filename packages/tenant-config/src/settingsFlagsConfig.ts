import { dirname } from "node:path";
import { debugLog } from "auth0vant/packages/core/src/index.js";
import { loadTenantConfigFile, TENANT_CONFIG_FILENAME } from "./tenantConfigFile.js";

// Some tenant flags Auth0 accepts in the documented PATCH schema are still rejected on write for
// a specific tenant - not "Additional properties not allowed" (that's a universal, schema-level
// restriction already filtered in core's removeUnwritableTenantFlags), but "Updating the X flag
// is not allowed. Please contact us if you need additional information." Auth0 signals which
// tenants this applies to with a `cannot_change_<flag>: true` sibling flag on GET - but that's
// read back here as data, not treated as an instruction to auto-filter, since not every
// tenant-specific restriction is guaranteed to carry one. Instead this stays an explicit,
// per-tenant opt-in: a tenant hits the error once, confirms it's really tenant-specific (not a
// temporary/support-lifted restriction), and lists the flag here - .auth0vant.json's "push" key
// (see tenantConfigFile.ts's TenantPushConfig), merged tenant-over-shared same as "validate".
export function loadUnwritableSettingsFlags(tenantDir: string): string[] {
  const tenantsRoot = dirname(tenantDir);
  const { push } = loadTenantConfigFile(tenantDir, tenantsRoot);
  const settings = push?.settings;
  if (settings === undefined) return [];

  if (
    typeof settings !== "object" ||
    settings === null ||
    Array.isArray(settings) ||
    !("unwritableFlags" in settings)
  ) {
    return [];
  }

  const { unwritableFlags } = settings;
  if (!Array.isArray(unwritableFlags)) {
    console.warn(
      `Warning: ${TENANT_CONFIG_FILENAME}'s "push.settings.unwritableFlags" must be an array. Ignoring it.`
    );
    return [];
  }

  return unwritableFlags;
}

// Applied right before a settings push - strips any flag this tenant's config lists as
// unwritable, logging each one the same way core's own write-path filters do.
export function removeTenantUnwritableFlags(
  tenantDir: string,
  record: Record<string, unknown>
): Record<string, unknown> {
  const unwritableFlags = loadUnwritableSettingsFlags(tenantDir);
  const flags = record.flags;
  if (unwritableFlags.length === 0 || !flags || typeof flags !== "object") return record;

  const filteredFlags: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flags as Record<string, unknown>)) {
    if (unwritableFlags.includes(key)) {
      debugLog(
        `[settings] stripping "flags.${key}" - listed as unwritable in this tenant's ${TENANT_CONFIG_FILENAME}`
      );
    } else {
      filteredFlags[key] = value;
    }
  }

  return { ...record, flags: filteredFlags };
}
