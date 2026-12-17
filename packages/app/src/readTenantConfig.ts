import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type { Management } from "auth0";

import { resolveTenantDomain } from "auth0vant/packages/tenant-config/src/resolveTenantDomain.js";
import type { TenantConfig } from "./types.js";

type CustomDomain = Management.CustomDomain;

export function readTenantConfig(tenantDir: string): TenantConfig {
  const tenantDomain = resolveTenantDomain(tenantDir);
  if (!tenantDomain) {
    throw new Error(
      `Could not resolve a domain for ${tenantDir} - checked resource-servers/ and .auth0vant.json's "domain".`
    );
  }

  const { customDomains, defaultCustomDomain } = readCustomDomains(tenantDir);
  const loginDomain = defaultCustomDomain ?? tenantDomain;
  const friendlyName = readFriendlyName(tenantDir) ?? tenantDomain;

  return { tenantDomain, loginDomain, customDomains, defaultCustomDomain, friendlyName };
}

function readFriendlyName(tenantDir: string): string | null {
  try {
    const content = readFileSync(join(tenantDir, "settings", "settings.json"), "utf-8");
    const tenant = JSON.parse(content) as { friendly_name?: string };
    return tenant.friendly_name ?? null;
  } catch {
    return null;
  }
}

function readCustomDomains(tenantDir: string): {
  customDomains: string[];
  defaultCustomDomain: string | null;
} {
  const customDomainsDir = join(tenantDir, "custom-domains");

  let files: string[];
  try {
    files = readdirSync(customDomainsDir).filter((f) => f.endsWith(".json"));
  } catch {
    return { customDomains: [], defaultCustomDomain: null };
  }

  const domains = files.map(
    (file) =>
      JSON.parse(readFileSync(join(customDomainsDir, file), "utf-8")) as CustomDomain
  );

  const ready = domains.filter((d) => d.status === "ready");
  const defaultDomain = ready.find((d) => d.is_default);
  const others = ready.filter((d) => !d.is_default);
  const customDomains = [defaultDomain, ...others].filter(Boolean).map((d) => d!.domain!);

  return { customDomains, defaultCustomDomain: defaultDomain?.domain ?? null };
}
