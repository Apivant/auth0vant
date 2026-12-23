import { join } from "node:path";
import chalk from "chalk";
import {
  createFileCache,
  getClientCredentialsToken,
  type ExistingTenant,
  type TenantEnv,
} from "auth0vant/packages/core/src/index.js";
import { resolveTenantDomain } from "../../resolveTenantDomain.js";
import { resolveTenantFriendlyName } from "../../resolveTenantFriendlyName.js";
import { resolveTenantTag } from "../../resolveTenantTag.js";
import { resolveTenantType } from "../../resolveTenantType.js";
import { renderTerminalTable } from "../utils/terminalTable.js";

export interface TenantReportRow {
  // The tenant directory name under tenants/ - what every other command's --tenant flag matches
  // against. Distinct from name below (Auth0's own friendly_name), which a tenant may never have
  // set.
  folder: string;
  // Auth0's own tenant Settings "friendly_name" - see resolveTenantFriendlyName.ts. Undefined when
  // the tenant has no local settings.json yet, or never set one.
  name?: string;
  // The tenant's raw tenant_tag from .auth0vant.json - see resolveTenantTag.ts. Undefined when
  // unset.
  tag?: string;
  type: string;
  domain: string;
  ready: boolean;
  note?: string;
}

// The plain-text placeholder for a blank Name/Tag cell in the saved Markdown report.
function textOrNotSet(value: string | undefined): string {
  return value && value !== "" ? value : "Not set";
}

// The terminal counterpart to textOrNotSet above - gray, so a blank cell reads as "nothing
// configured" rather than a real value.
function cellOrNotSet(value: string | undefined): string {
  return value && value !== "" ? value : chalk.gray("Not set");
}

// Colors a tenant's type by its blast radius - DELETE (red) can destroy live data, PUSH (yellow)
// writes but doesn't delete, PULL (green) only reads. The "-" placeholder for an unconfigured
// tenant_type is left as plain text.
function colorTenantType(type: string): string {
  if (type === "DELETE") return chalk.red(type);
  if (type === "PUSH") return chalk.yellow(type);
  if (type === "PULL") return chalk.green(type);
  return type;
}

// Whether this tenant's local credentials can actually get a management token right now -
// "ready" meaning connected and usable, not any particular scope (that's bootstrapTenant's job,
// for a specific command - this report doesn't know or care what any command might need). Reuses
// the exact on-disk cache bootstrapTenant itself uses (tenants/<name>/.management-token.json), so
// a token this report just confirmed is the same one a real command would reuse next, instead of
// wasting a fetch.
async function checkReadiness(
  tenantDir: string,
  domain: string | undefined,
  env: TenantEnv
): Promise<{ ready: boolean; note?: string }> {
  if (!domain) return { ready: false, note: "no domain configured" };
  if (!env.M2M_CLIENT_ID || !env.M2M_CLIENT_SECRET) {
    return { ready: false, note: "missing M2M credentials" };
  }

  try {
    const cache = createFileCache(join(tenantDir, ".management-token.json"));
    await getClientCredentialsToken(domain, env.M2M_CLIENT_ID, env.M2M_CLIENT_SECRET, {
      cache,
    });
    return { ready: true };
  } catch (err) {
    return {
      ready: false,
      note: err instanceof Error ? err.message : "failed to get a token",
    };
  }
}

// One tenant at a time, not in parallel - this is making a real network call per tenant, and
// nothing about these calls is independent enough to assume bursting them is fine.
export async function buildTenantReportRows(
  tenants: ExistingTenant[],
  tenantsRoot: string
): Promise<TenantReportRow[]> {
  const rows: TenantReportRow[] = [];
  for (const tenant of tenants) {
    const tenantDir = join(tenantsRoot, tenant.name);
    const domain = resolveTenantDomain(tenantDir);
    const type = resolveTenantType(tenantDir);
    const { ready, note } = await checkReadiness(tenantDir, domain, tenant.env);
    rows.push({
      folder: tenant.name,
      name: resolveTenantFriendlyName(tenantDir),
      tag: resolveTenantTag(tenantDir),
      type: type ?? "-",
      domain: domain ?? "-",
      ready,
      note,
    });
  }
  return rows;
}

// The file saved to reports/, if asked to - see commands/report.ts's own printAndMaybeSave.
export function buildTenantsReport(rows: TenantReportRow[]): string {
  const lines = [
    "# Tenants Report",
    "",
    "| Folder | Name | Tag | Type | Domain | Ready | Notes |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.folder} | ${textOrNotSet(row.name)} | ${textOrNotSet(row.tag)} | ` +
        `${row.type} | ${row.domain} | ${row.ready ? "Yes" : "No"} | ${row.note ?? ""} |`
    ),
  ];
  return lines.join("\n") + "\n";
}

// What's actually printed to the terminal - a real bordered table instead of raw Markdown pipes,
// built from the exact same rows buildTenantsReport uses. Ready/not-ready and Type are both
// colored, since those are the columns someone scanning this report actually needs to pick out
// quickly - see colorTenantType above for what each type color means. Name/Tag are grayed out
// ("Not set") rather than left blank when a tenant has neither configured - see cellOrNotSet.
export function buildTenantsTerminalTable(rows: TenantReportRow[]): string {
  return renderTerminalTable(
    ["Folder", "Name", "Tag", "Type", "Domain", "Ready", "Notes"],
    rows.map((row) => [
      row.folder,
      cellOrNotSet(row.name),
      cellOrNotSet(row.tag),
      colorTenantType(row.type),
      row.domain,
      row.ready ? chalk.green("Yes") : chalk.red("No"),
      row.note ?? "",
    ])
  );
}
