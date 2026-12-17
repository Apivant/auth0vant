import { readdirSync } from "node:fs";

export const TENANTS_DIR = "./tenants";

// Every tenant directory available to this project - the same set /admin offers to switch to.
export function listTenantNames(): string[] {
  return readdirSync(TENANTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();
}
