import { readFileSync } from "node:fs";
import { join } from "node:path";

// The single place every command resolves a tenant's friendly name - settings/settings.json's own
// "friendly_name" (Auth0's own tenant Settings field, see entityRegistry.ts's "settings" entity),
// pulled down locally the same as any other entity. Returns undefined if the tenant has no local
// settings.json yet (never pulled) or friendly_name was never set - never fatal, same "warn,
// don't exit" pattern every other resolveTenant* utility uses.
export function resolveTenantFriendlyName(tenantDir: string): string | undefined {
  let friendlyName: unknown;
  try {
    const parsed = JSON.parse(
      readFileSync(join(tenantDir, "settings", "settings.json"), "utf-8")
    ) as Record<string, unknown>;
    friendlyName = parsed.friendly_name;
  } catch {
    return undefined;
  }
  return typeof friendlyName === "string" && friendlyName !== ""
    ? friendlyName
    : undefined;
}
