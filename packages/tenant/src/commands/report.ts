import { strict as assert } from "node:assert";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import chalk from "chalk";
import type { Command } from "commander";
import {
  listTenantDirectories,
  loadTenantUserSchema,
  printStepDone,
  PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { readClients } from "auth0vant/packages/app/src/readClients.js";
import { resolveTenantDirectory } from "../bootstrapTenant.js";
import {
  buildClientsReport,
  buildClientsTerminalTable,
} from "../report/reports/clients.js";
import {
  buildTenantReportRows,
  buildTenantsReport,
  buildTenantsTerminalTable,
} from "../report/reports/tenants.js";
import {
  buildUserSchemaReport,
  buildUserSchemaTerminalTable,
} from "../report/reports/userSchema.js";
import {
  findReportDefinition,
  reportMenuLabel,
  REPORT_REGISTRY,
  type ReportDefinition,
} from "../report/registry.js";
import { resolveReportPath } from "../report/utils/reportPath.js";

interface ReportOptions {
  tenant?: string;
  report?: string;
  // true unless --no-file was passed - see registerReportCommand's own --no-file option.
  file: boolean;
}

function reportsDir(): string {
  return resolve(process.cwd(), "reports");
}

function writeReport(path: string, content: string): void {
  mkdirSync(reportsDir(), { recursive: true });
  writeFileSync(path, content, "utf-8");
  printStepDone(`Report written to ${path}`);
}

// Every report ends here - print a real bordered table to the terminal (via cli-table3, rather
// than raw Markdown), then, for a report the registry marks hasFileOutput, ask whether to also
// save the Markdown content to reports/ (overwriting any earlier report of the same name/tenant,
// same as before - re-run the command for a fresh one rather than keeping a history). Declining
// leaves reports/ untouched; the content is always one re-run away, so there's nothing to lose by
// saying no. A report with hasFileOutput: false skips the prompt entirely - there's nothing to
// save - and so does --no-file (saveFile: false), which skips it unconditionally rather than
// asking and then discarding a "yes".
async function printAndMaybeSave(
  prompts: PromptSession,
  terminalOutput: string,
  markdownContent: string,
  reportName: string,
  saveFile: boolean,
  tenantName?: string
): Promise<void> {
  console.log(`\n${terminalOutput}\n`);

  const report = findReportDefinition(reportName);
  assert(report, `Unknown report: "${reportName}"`);
  if (!report.hasFileOutput || !saveFile) return;

  const save = await prompts.confirm("Save this report to a file?");
  if (!save) return;

  const reportPath = resolveReportPath(reportsDir(), reportName, "md", { tenantName });
  writeReport(reportPath, markdownContent);
}

async function runClientsReport(
  options: ReportOptions,
  prompts: PromptSession
): Promise<void> {
  const tenantsRoot = join(process.cwd(), "tenants");
  const { tenantName, tenantDir } = await resolveTenantDirectory(
    tenantsRoot,
    prompts,
    options.tenant
  );

  const clients = readClients(tenantDir);
  const markdownContent = buildClientsReport(clients, tenantName);
  const terminalOutput =
    chalk.bold(`Clients Report - ${tenantName}`) +
    "\n\n" +
    buildClientsTerminalTable(clients);
  await printAndMaybeSave(
    prompts,
    terminalOutput,
    markdownContent,
    "clients",
    options.file,
    tenantName
  );
}

async function runUserSchemaReport(
  prompts: PromptSession,
  saveFile: boolean
): Promise<void> {
  // user-schema.ts lives at the project root, not per-tenant - see loadTenantUserSchema's
  // other call site in packages/app/src/createApp.ts.
  const projectRoot = process.cwd();

  const schema = await loadTenantUserSchema(projectRoot);
  assert(schema, `No user-schema.ts found in ${projectRoot}`);

  const markdownContent = buildUserSchemaReport(schema);
  const terminalOutput =
    chalk.bold("User Schema Report") + "\n\n" + buildUserSchemaTerminalTable(schema);
  await printAndMaybeSave(
    prompts,
    terminalOutput,
    markdownContent,
    "user-schema",
    saveFile
  );
}

// No --tenant flag applies here - this is a cross-tenant summary, not scoped to one. Each
// tenant's readiness is checked by actually trying to get a management token against its own
// local credentials (the same on-disk cache bootstrapTenant uses), not just by reading local
// config - see tenants.ts's own checkReadiness for what counts as "ready".
async function runTenantsReport(
  prompts: PromptSession,
  saveFile: boolean
): Promise<void> {
  const tenantsRoot = join(process.cwd(), "tenants");
  const tenants = await listTenantDirectories(tenantsRoot);
  assert(tenants.length > 0, "No tenant directories found.");

  const rows = await buildTenantReportRows(tenants, tenantsRoot);
  const markdownContent = buildTenantsReport(rows);
  const terminalOutput =
    chalk.bold("Tenants Report") + "\n\n" + buildTenantsTerminalTable(rows);
  await printAndMaybeSave(prompts, terminalOutput, markdownContent, "tenants", saveFile);
}

function requireReport(name: string): ReportDefinition {
  const report = findReportDefinition(name);
  assert(
    report,
    `Unknown report "${name}". Known reports: ${REPORT_REGISTRY.map((r) => r.name).join(", ")}`
  );
  return report;
}

async function runReport(options: ReportOptions, prompts: PromptSession): Promise<void> {
  const reportName = options.report
    ? requireReport(options.report).name
    : await prompts.select<string>(
        "Which report do you want to generate?",
        REPORT_REGISTRY.map((report) => ({
          label: reportMenuLabel(report),
          value: report.name,
        }))
      );

  if (reportName === "clients") {
    await runClientsReport(options, prompts);
  } else if (reportName === "user-schema") {
    await runUserSchemaReport(prompts, options.file);
  } else {
    await runTenantsReport(prompts, options.file);
  }
}

export function registerReportCommand(program: Command): void {
  program
    .command("report")
    .description(
      "Generate a report from a tenant's local config - never writes to Auth0. Prompts for " +
        "which report to generate, prints it to the terminal, then asks whether to save it."
    )
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .option(
      "--report <name>",
      `which report to generate (skips interactive selection): ${REPORT_REGISTRY.map((r) => r.name).join(", ")}`
    )
    .option("--no-file", "skip the prompt to save this report to a file")
    .action(async (options: ReportOptions) => {
      const prompts = new PromptSession();
      try {
        await runReport(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
