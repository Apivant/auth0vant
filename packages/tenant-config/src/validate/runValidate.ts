import { strict as assert } from "node:assert";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Management } from "auth0";
import chalk from "chalk";
import {
  loadTenantUserSchema,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { resolveTenantDirectory } from "../bootstrapTenant.js";
import { loadTenantConfigFile, TENANT_CONFIG_FILENAME } from "../tenantConfigFile.js";
import {
  validateActionModules,
  validateActions,
} from "./entity-handlers/actions/index.js";
import {
  type AttackProtectionConfig,
  validateAttackProtection,
} from "./entity-handlers/attackProtection/index.js";
import { validateClients } from "./entity-handlers/clients/index.js";
import { validateCustomDomains } from "./entity-handlers/customDomain/index.js";
import { validateDatabases } from "./entity-handlers/databases/index.js";
import { validateErrorPageTemplate } from "./entity-handlers/errorPageTemplate/index.js";
import { validateEventStreams } from "./entity-handlers/eventStreams/index.js";
import { validateResourceServers } from "./entity-handlers/resourceServers/index.js";
import { validateTenantSettings } from "./entity-handlers/tenantSettings/index.js";
import { buildCsvReport, resolveCsvPath } from "./utils/csvReport.js";
import { ENTITY_DEFINITIONS } from "./utils/definitions.js";
import { LEVEL_COLOR, LEVEL_ORDER } from "./utils/levels.js";
import { isFindingSkipped, loadSkipConfig } from "./utils/skipConfig.js";
import { normalizeTenantTag, type TenantTag } from "./utils/tenantTag.js";
import type { Finding, FindingLevel, ValidationDefinition } from "./utils/types.js";

export interface ValidateOptions {
  tenant?: string;
  tenantTag?: string;
  entity?: string[];
  showPassed: boolean;
  verbose: boolean;
  csv?: string;
}

// Every entity watch/pull/push can target (entityRegistry.ts's own ENTITY_REGISTRY), plus
// "event-streams" - a legacy, validate-only entity that predates the generic entityRegistry-driven
// pull/push system and has no registry entry of its own (see reconcileTriggerBindings.ts). Only
// about half of these have a dedicated branch below with real checks (clients, actions,
// action-modules, attack-protection, custom-domains, database-connections, event-streams, pages,
// resource-servers, settings) - every other name here (grants, connections, branding,
// branding-ulp, email-provider, email-templates, mfa, phone-provider, phone-templates,
// prompts-partials, prompts-text, triggers) is a known, intentional gap with no checks yet (see
// "agents/plans/012 Add APIs (resource servers) and grants.md"), so it falls through
// loadAndValidate's final `return []` below - still selectable and still reports "No issues found"
// rather than refusing to run at all. "email-templates" used to have real checks here too, against
// the old auth0-deploy-cli-exported "emails/" directory shape - removed along with that dependency
// (nothing writes that directory anymore, so they could never produce a finding again); see
// "agents/plans/017 Add email and phone templates.md" for why they were already known-mismatched
// with this project's own, newer "email-templates/<name>/metadata.json" shape even before that.
const SUPPORTED_ENTITIES = [
  "clients",
  "actions",
  "action-modules",
  "attack-protection",
  "branding",
  "branding-ulp",
  "connections",
  "custom-domains",
  "database-connections",
  "email-provider",
  "email-templates",
  "event-streams",
  "flow-vault-connections",
  "flows",
  "forms",
  "grants",
  "mfa",
  "pages",
  "phone-provider",
  "phone-templates",
  "prompts-partials",
  "prompts-text",
  "resource-servers",
  "settings",
  "triggers",
] as const;
type SupportedEntity = (typeof SUPPORTED_ENTITIES)[number];

// ENTITY_DEFINITIONS has no separate entry for "action-modules" - it shares
// the "actions" DEFINITIONS map.
const DEFINITIONS_ENTITY_NAMES: Partial<Record<SupportedEntity, string>> = {
  "action-modules": "actions",
};

function definitionsForEntity(
  entity: SupportedEntity
): Record<string, ValidationDefinition> {
  const key = DEFINITIONS_ENTITY_NAMES[entity] ?? entity;
  return ENTITY_DEFINITIONS.find((d) => d.entity === key)?.definitions ?? {};
}

function entityDirPath(tenantDir: string, entity: SupportedEntity): string {
  return join(tenantDir, entity);
}

function getEntityFiles(tenantDir: string, entity: SupportedEntity): string[] {
  const dir = entityDirPath(tenantDir, entity);
  if (!existsSync(dir)) return [];

  if (entity === "database-connections") {
    return readdirSync(dir).filter((f) => {
      const subDir = join(dir, f);
      return statSync(subDir).isDirectory() && existsSync(join(subDir, "metadata.json"));
    });
  }

  if (entity === "pages") {
    return readdirSync(dir).filter((f) => f.endsWith(".liquid") || f.endsWith(".json"));
  }

  if (
    entity === "actions" ||
    entity === "action-modules" ||
    entity === "email-templates"
  ) {
    // Metadata and code live together as <name>/metadata.json + a sidecar file (code.js for
    // actions/action-modules, body.liquid for email-templates - entityRegistry.ts's own codeField
    // entries), not a flat <name>.json - join(dir, f) below still works unchanged since each entry
    // here is already "<name>/metadata.json", relative to dir. No dedicated validate branch reads
    // email-templates further below (removed along with auth0-deploy-cli - see this file's own
    // comment on SUPPORTED_ENTITIES above), so this is only ever used to detect whether any local
    // records exist at all for it.
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(entry.name, "metadata.json"));
  }

  if (entity === "prompts-partials") {
    // nestedCodeFields entity, not a singleton - each prompt's own Liquid partials live nested
    // under their own <prompt-name>/ subdirectory (entityRegistry.ts's own nestedCodeFields doc
    // comment), not as flat <name>.json files directly in this directory. No dedicated validate
    // branch reads these further below, so this is only ever used to detect whether any local
    // records exist at all.
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  }

  return readdirSync(dir).filter((f) => f.endsWith(".json"));
}

async function loadAndValidate(
  tenantDir: string,
  entity: SupportedEntity,
  userSchema: Awaited<ReturnType<typeof loadTenantUserSchema>>,
  tenantTag: TenantTag | undefined
): Promise<Finding[]> {
  const files = getEntityFiles(tenantDir, entity);

  if (entity === "clients") {
    const clients = files.map(
      (f) =>
        JSON.parse(
          readFileSync(join(entityDirPath(tenantDir, entity), f), "utf-8")
        ) as Management.Client
    );
    console.log(`Validating ${clients.length} client(s)...`);
    return validateClients(clients, tenantTag);
  }

  if (entity === "actions" || entity === "action-modules") {
    const items = files.map((f) => {
      const item = JSON.parse(
        readFileSync(join(entityDirPath(tenantDir, entity), f), "utf-8")
      );
      // f is "<dirname>/metadata.json" - code.js lives alongside it in that same directory;
      // metadata.json itself needs no "code" property at all for this to work (see
      // localEntityFiles.ts's readEntityRecord for the same convention), so this never trusts
      // item.code's own value, present or not.
      const codePath = join(entityDirPath(tenantDir, entity), dirname(f), "code.js");
      if (existsSync(codePath)) {
        item.code = readFileSync(codePath, "utf-8");
      }
      return item;
    });

    if (entity === "actions") {
      console.log(`Validating ${items.length} action(s)...`);
      return validateActions(items, userSchema, tenantTag);
    } else {
      console.log(`Validating ${items.length} action module(s)...`);
      return validateActionModules(items, tenantTag);
    }
  }

  if (entity === "attack-protection") {
    const fileKeyMap: Record<string, keyof AttackProtectionConfig> = {
      "bot-detection.json": "botDetection",
      "breached-password-detection.json": "breachedPasswordDetection",
      "brute-force-protection.json": "bruteForceProtection",
      "phone-provider-protection.json": "phoneProviderProtection",
      "suspicious-ip-throttling.json": "suspiciousIpThrottling",
    };
    const config: AttackProtectionConfig = {};
    for (const f of files) {
      const key = fileKeyMap[f];
      if (key) {
        config[key] = JSON.parse(
          readFileSync(join(entityDirPath(tenantDir, entity), f), "utf-8")
        );
      }
    }
    console.log("Validating attack protection...");
    return validateAttackProtection(config, tenantTag);
  }

  if (entity === "custom-domains") {
    const customDomains = files.map((f) =>
      JSON.parse(readFileSync(join(entityDirPath(tenantDir, entity), f), "utf-8"))
    );
    console.log(`Validating ${customDomains.length} custom domain(s)...`);
    return validateCustomDomains(customDomains, tenantTag);
  }

  if (entity === "database-connections") {
    const databases = files.map((f) => {
      const connectionDir = join(entityDirPath(tenantDir, entity), f);
      const database = JSON.parse(
        readFileSync(join(connectionDir, "metadata.json"), "utf-8")
      );
      // customScripts holds "./script.js" references relative to the connection's own
      // directory, not inline code - resolve them here so checks (hardcoded-value
      // detection, ESLint) see the actual script content, same as actions' item.code.
      const customScripts = database.options?.customScripts;
      if (customScripts && typeof customScripts === "object") {
        for (const [key, value] of Object.entries(customScripts)) {
          if (typeof value === "string" && value.startsWith("./")) {
            customScripts[key] = readFileSync(join(connectionDir, value), "utf-8");
          }
        }
      }
      return database;
    });
    console.log(`Validating ${databases.length} database connection(s)...`);
    return validateDatabases(databases, tenantTag);
  }

  if (entity === "event-streams") {
    const eventStreams = files.map((f) =>
      JSON.parse(readFileSync(join(entityDirPath(tenantDir, entity), f), "utf-8"))
    );
    console.log(`Validating ${eventStreams.length} event stream(s)...`);
    return validateEventStreams(eventStreams, tenantTag);
  }

  if (entity === "pages") {
    const templateFile = files.find((f) => f.endsWith(".liquid"));
    if (!templateFile) return [];
    const errorPageTemplate = readFileSync(
      join(entityDirPath(tenantDir, entity), templateFile),
      "utf-8"
    );
    console.log("Validating error page template...");
    return validateErrorPageTemplate(errorPageTemplate, tenantTag);
  }

  if (entity === "resource-servers") {
    const resourceServers = files.map((f) =>
      JSON.parse(readFileSync(join(entityDirPath(tenantDir, entity), f), "utf-8"))
    );
    console.log(`Validating ${resourceServers.length} resource server(s)...`);
    return validateResourceServers(resourceServers, tenantTag);
  }

  if (entity === "settings") {
    const tenant = JSON.parse(
      readFileSync(join(entityDirPath(tenantDir, entity), files[0]), "utf-8")
    );
    console.log("Validating tenant settings...");
    return validateTenantSettings(tenant, tenantTag);
  }

  return [];
}

function printPassed(
  showPassed: boolean,
  allFindings: Finding[],
  relevantDefinitions: Record<string, ValidationDefinition>,
  passedCodes: string[]
): void {
  if (!showPassed || passedCodes.length === 0) return;
  console.log("\nPassed:");
  for (const code of passedCodes) {
    console.log(chalk.green(`  [PASSED] ${code}`));
    console.log(chalk.gray(`    ${relevantDefinitions[code].description}`));
  }
  console.log("");
}

export async function runValidate(
  options: ValidateOptions,
  prompts: PromptSession
): Promise<void> {
  let cliTenantTag: TenantTag | undefined;
  if (options.tenantTag !== undefined) {
    cliTenantTag = normalizeTenantTag(options.tenantTag);
    assert(
      cliTenantTag !== undefined,
      `Invalid --tenant-tag "${options.tenantTag}". Valid options: dev, stage, prod ` +
        `(or development, staging, production).`
    );
  }

  if (options.csv !== undefined) {
    assert(
      existsSync(options.csv) && statSync(options.csv).isDirectory(),
      `--csv directory "${options.csv}" does not exist.`
    );
  }

  const tenantsRoot = join(process.cwd(), "tenants");
  const { tenantDir } = await resolveTenantDirectory(
    tenantsRoot,
    prompts,
    options.tenant
  );

  // user-schema.ts lives at the project root, not per-tenant - see loadTenantUserSchema's
  // call site in src/app/createApp.ts. Optional: a project without one just skips any
  // validation that depends on it.
  const userSchema = await loadTenantUserSchema(process.cwd());

  const csvPath = options.csv ? resolveCsvPath(options.csv, tenantDir) : null;
  if (csvPath !== null) {
    assert(!existsSync(csvPath), `CSV output file "${csvPath}" already exists.`);
  }

  // --tenant-tag wins when both are present; a tenant's own .auth0vant.json is the fallback so
  // environment-specific checks are scoped correctly without having to pass the flag every time.
  const configTenantTagRaw = loadTenantConfigFile(tenantDir, tenantsRoot).tenant_tag;
  let configTenantTag: TenantTag | undefined;
  if (typeof configTenantTagRaw === "string") {
    configTenantTag = normalizeTenantTag(configTenantTagRaw);
    if (configTenantTag === undefined) {
      console.warn(
        `Warning: ${TENANT_CONFIG_FILENAME}'s "tenant_tag" value "${configTenantTagRaw}" is not ` +
          `recognized. Expected dev, stage, prod (or development, staging, production).`
      );
    }
  }
  const tenantTag = cliTenantTag ?? configTenantTag;

  const skipConfig = loadSkipConfig(tenantDir, tenantsRoot);

  const availableEntities = SUPPORTED_ENTITIES.filter(
    (e) => getEntityFiles(tenantDir, e).length > 0
  );
  assert(
    availableEntities.length > 0,
    "No supported entity directories with data found in this tenant."
  );

  let selectedEntities: SupportedEntity[] = availableEntities;
  if (options.entity && options.entity.length > 0) {
    selectedEntities = options.entity.map((name) => {
      assert(
        (SUPPORTED_ENTITIES as readonly string[]).includes(name),
        `Invalid --entity "${name}". Valid options: ${SUPPORTED_ENTITIES.join(", ")}`
      );
      const entity = name as SupportedEntity;
      assert(
        availableEntities.includes(entity),
        `No data found for entity "${name}" in this tenant.`
      );
      return entity;
    });
  }

  const allFindings: Finding[] = (
    await Promise.all(
      selectedEntities.map((entity) =>
        loadAndValidate(tenantDir, entity, userSchema, tenantTag)
      )
    )
  ).flat();

  const findings = allFindings.filter((f) => !isFindingSkipped(f, skipConfig));
  const skippedCount = allFindings.length - findings.length;

  const sorted = [...findings].sort(
    (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]
  );

  const relevantDefinitions: Record<string, ValidationDefinition> = Object.assign(
    {},
    ...selectedEntities.map(definitionsForEntity)
  );
  const passedCodes = Object.keys(relevantDefinitions)
    .filter((code) => !allFindings.some((f) => f.code === code))
    .sort(
      (a, b) =>
        LEVEL_ORDER[relevantDefinitions[a].level] -
        LEVEL_ORDER[relevantDefinitions[b].level]
    );

  const codeToEntity: Record<string, string> = {};
  for (const entity of selectedEntities) {
    const key = DEFINITIONS_ENTITY_NAMES[entity] ?? entity;
    for (const code of Object.keys(definitionsForEntity(entity))) {
      codeToEntity[code] = key;
    }
  }

  const skippedFindings = allFindings.filter((f) => isFindingSkipped(f, skipConfig));

  function writeCsvIfRequested(): void {
    if (!csvPath) return;
    const report = buildCsvReport({
      findings: sorted,
      skippedFindings,
      passedCodes,
      definitions: relevantDefinitions,
      codeToEntity,
    });
    writeFileSync(csvPath, report, "utf-8");
    console.log(chalk.gray(`Wrote CSV report to ${csvPath}`));
  }

  if (sorted.length === 0) {
    console.log(chalk.green("No issues found."));
    if (skippedCount > 0) {
      console.log(
        chalk.gray(`(${skippedCount} finding(s) skipped via ${TENANT_CONFIG_FILENAME})`)
      );
    }
    printPassed(options.showPassed, allFindings, relevantDefinitions, passedCodes);
    writeCsvIfRequested();
    return;
  }

  const counts: Record<FindingLevel, number> = {
    critical: 0,
    important: 0,
    recommended: 0,
    informational: 0,
  };

  for (const f of sorted) counts[f.level]++;

  console.log("\nSummary:");
  console.log(`  ${LEVEL_COLOR.critical(`Critical:      ${counts.critical}`)}`);
  console.log(`  ${LEVEL_COLOR.important(`Important:     ${counts.important}`)}`);
  console.log(`  ${LEVEL_COLOR.recommended(`Recommended:   ${counts.recommended}`)}`);
  console.log(`  ${LEVEL_COLOR.informational(`Informational: ${counts.informational}`)}`);
  if (skippedCount > 0) {
    console.log(
      chalk.gray(`  Skipped:       ${skippedCount} (via ${TENANT_CONFIG_FILENAME})`)
    );
  }
  console.log("");

  for (const finding of sorted) {
    const color = LEVEL_COLOR[finding.level];
    console.log(
      color(`[${finding.level.toUpperCase()}] ${finding.entityName} - ${finding.message}`)
    );
    if (options.verbose) {
      const property = relevantDefinitions[finding.code]?.property ?? "unknown";
      console.log(chalk.gray(`  code: ${finding.code}  setting: ${property}`));
      console.log("");
    }
  }

  printPassed(options.showPassed, allFindings, relevantDefinitions, passedCodes);
  writeCsvIfRequested();
}
