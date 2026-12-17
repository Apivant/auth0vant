import { join } from "node:path";

import { loadTenantConfigFile } from "auth0vant/packages/tenant-config/src/tenantConfigFile.js";

export interface TenantDomainEntry {
  name: string;
  domain?: string;
}

// A single running instance can have more than one tenant's log stream pointed at it (tenant
// switching), and an incoming webhook call has no session to say which one is "active" - so this
// reads every tenant directory's own .auth0vant.json "domain" up front instead of trusting
// whichever tenant happens to be currently selected in the demo.
export function listTenantDomains(
  tenantsRoot: string,
  tenantNames: string[]
): TenantDomainEntry[] {
  return tenantNames.map((name) => {
    const config = loadTenantConfigFile(join(tenantsRoot, name), tenantsRoot);
    return {
      name,
      domain: typeof config.domain === "string" ? config.domain : undefined,
    };
  });
}

// Auth0 log events carry a `hostname` field (e.g. "my-tenant.us.auth0.com", or a custom domain) -
// matching it against each tenant's own domain is how the Slack message knows which environment
// an event actually came from.
export function resolveTenantName(
  hostname: string | undefined,
  tenants: TenantDomainEntry[]
): string {
  if (!hostname) return "unknown tenant";
  const match = tenants.find(
    (t) => t.domain && t.domain.toLowerCase() === hostname.toLowerCase()
  );
  return match?.name ?? "unknown tenant";
}
