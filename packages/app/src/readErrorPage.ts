import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface ErrorPageConfig {
  html?: string;
  show_log_link?: boolean;
  url?: string;
}

// Reads the "pages" entity's local files directly (tenants/<tenant>/pages/error-page.json +
// optional error-page.liquid sidecar) rather than going through tenant-config's entity machinery
// - same simple, dependency-free style as readGrants.ts. Tolerant of a tenant that's never
// pulled/pushed this entity at all.
export function readErrorPage(tenantDir: string): ErrorPageConfig {
  const metadataPath = join(tenantDir, "pages", "error-page.json");
  if (!existsSync(metadataPath)) return {};

  let config: ErrorPageConfig;
  try {
    config = JSON.parse(readFileSync(metadataPath, "utf-8")) as ErrorPageConfig;
  } catch {
    return {};
  }

  const htmlPath = join(tenantDir, "pages", "error-page.liquid");
  if (existsSync(htmlPath)) {
    config.html = readFileSync(htmlPath, "utf-8");
  }

  return config;
}
