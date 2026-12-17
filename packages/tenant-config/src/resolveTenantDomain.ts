import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

import { loadTenantConfigFile } from "./tenantConfigFile.js";

// The Management API resource server's identifier is always exactly this shape, and Auth0
// provisions/owns it per tenant - more authoritative than anything hand-typed into a config file.
const MANAGEMENT_API_IDENTIFIER_PATTERN = /^https:\/\/(.+)\/api\/v2\/?$/;

// Finds it by is_system rather than by filename ("Auth0 Management API.json") - the filename
// comes from the deploy-cli's own dump of the resource server's `name`, which isn't otherwise
// enforced, while is_system is the one thing Auth0 itself guarantees for this entry.
function readManagementApiDomain(tenantDir: string): string | undefined {
  const resourceServersDir = join(tenantDir, "resource-servers");

  let fileNames: string[];
  try {
    fileNames = readdirSync(resourceServersDir).filter((f) => f.endsWith(".json"));
  } catch {
    return undefined;
  }

  for (const fileName of fileNames) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(join(resourceServersDir, fileName), "utf-8"));
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;

    const { is_system, identifier } = parsed as Record<string, unknown>;
    if (is_system !== true || typeof identifier !== "string") continue;

    const match = MANAGEMENT_API_IDENTIFIER_PATTERN.exec(identifier);
    if (match) return match[1];
  }

  return undefined;
}

// The single place every command resolves a tenant's live Auth0 domain from its checked-in
// config, in priority order:
//   1. resource-servers/*.json's Management API entry - reflects whatever the tenant actually
//      is right now, and self-heals a stale or mistyped .auth0vant.json.
//   2. .auth0vant.json's "domain" - the only source for a tenant whose .deploy-config.json
//      excludes resource-servers from export/import.
// Returns undefined if neither is available (a brand-new tenant with nothing exported yet) -
// callers decide how to handle that (prompt, or a clear error pointing at `init`).
export function resolveTenantDomain(tenantDir: string): string | undefined {
  const fromResourceServer = readManagementApiDomain(tenantDir);
  if (fromResourceServer) return fromResourceServer;

  const domain = loadTenantConfigFile(tenantDir, dirname(tenantDir)).domain;
  return typeof domain === "string" && domain !== "" ? domain : undefined;
}
