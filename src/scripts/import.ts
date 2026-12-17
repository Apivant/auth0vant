import process from "node:process";
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { dump } from "auth0-deploy-cli";
import type { AssetTypes } from "auth0-deploy-cli/lib/types.js";

import { getClientCredentialsToken } from "../../packages/core/src/clientCredentials.js";
import { withRetryOnInsufficientScope } from "../auth0/withRetryOnInsufficientScope.js";
import { createFileCache } from "../../packages/core/src/fileCache.js";
import { loadProjectConfig } from "../../packages/core/src/projectConfig.js";
import { selectPrompt } from "../../packages/core/src/selectPrompt.js";
import { buildAppUrls } from "../../packages/tenant-config/src/clientUrls.js";
import type { AppUrls } from "../../packages/tenant-config/src/clientUrls.js";
import { selectTenant } from "../../packages/core/src/selectTenant.js";
import { resolveTenantDomain } from "../../packages/tenant-config/src/resolveTenantDomain.js";
import { deployCliPush } from "../utils/deploy-cli/push-deploy.js";
import { loadDeployConfig } from "./utils/deployConfig.js";
import { DIR_TO_ASSET_TYPE } from "./utils/assetDirectories.js";

const entityFlagIndex = process.argv.indexOf("--entity");
const entityFlag =
  entityFlagIndex !== -1 ? (process.argv[entityFlagIndex + 1] ?? null) : null;

const { tenantDir, tenantType: resolvedTenantType } = await selectTenant();

if (resolvedTenantType !== "PUSH") {
  console.error(
    `This tenant type ("${resolvedTenantType}") doesn't allow import. Only PUSH does.`
  );
  process.exit(1);
}
// Re-bound as its own const so its type is the narrowed "PUSH" literal everywhere it's
// referenced below, deployCliPush's call sites included - a plain `if` guard on
// resolvedTenantType wouldn't narrow it inside those functions, since control-flow narrowing
// doesn't cross function boundaries.
const tenantType = resolvedTenantType;

const { M2M_CLIENT_ID, M2M_CLIENT_SECRET } = process.env;
const TENANT_DOMAIN = resolveTenantDomain(tenantDir);
const { localAppPort, deployedAppBaseUrl } = loadProjectConfig(process.cwd());

if (!TENANT_DOMAIN || !M2M_CLIENT_ID || !M2M_CLIENT_SECRET) {
  console.error(
    "Missing required environment variables, or no domain could be resolved for this " +
      "tenant (checked resource-servers/ and .auth0vant.json). Please check your .env file."
  );
  process.exit(1);
}

const { skipEntities } = loadDeployConfig(tenantDir);
const skipSet = new Set(skipEntities);

const dirOptions = readdirSync(tenantDir, { withFileTypes: true })
  .filter(
    (entry) =>
      entry.isDirectory() && entry.name in DIR_TO_ASSET_TYPE && !skipSet.has(entry.name)
  )
  .map((entry) => ({ label: entry.name, value: DIR_TO_ASSET_TYPE[entry.name]! }));

const options = [
  { label: "All", value: "__all__" as const },
  ...(skipSet.has("tenant")
    ? []
    : [{ label: "tenant.json", value: "tenant" as AssetTypes }]),
  ...dirOptions,
];

let selected: string;

if (entityFlag !== null) {
  if (skipSet.has(entityFlag)) {
    console.error(
      `Entity "${entityFlag}" is configured as skipped in .deploy-config.json.`
    );
    process.exit(1);
  }

  const validDirs = new Set([...Object.keys(DIR_TO_ASSET_TYPE), "tenant"]);

  if (!validDirs.has(entityFlag)) {
    console.error(
      `Invalid --entity "${entityFlag}". Valid options: ${[...validDirs].join(", ")}`
    );
    process.exit(1);
  }

  if (entityFlag !== "tenant" && !existsSync(join(tenantDir, entityFlag))) {
    console.error(`Entity directory not found in tenant: ${join(tenantDir, entityFlag)}`);
    process.exit(1);
  }

  selected = entityFlag === "tenant" ? "tenant" : DIR_TO_ASSET_TYPE[entityFlag]!;
} else {
  selected = await selectPrompt("Select an entity type to import:", options);
}

const allAssets: AssetTypes[] = [
  ...(skipSet.has("tenant") ? [] : (["tenant"] as AssetTypes[])),
  ...dirOptions.map((o) => o.value),
];
const selectedTypes: AssetTypes[] =
  selected === "__all__" ? allAssets : [selected as AssetTypes];

const cache = createFileCache(`${tenantDir}/.management-token.json`);

function withToken(fn: (token: string) => Promise<void>): Promise<void> {
  return withRetryOnInsufficientScope(
    () =>
      getClientCredentialsToken(TENANT_DOMAIN!, M2M_CLIENT_ID!, M2M_CLIENT_SECRET!, {
        cache,
      }),
    () => cache.clear(),
    fn
  );
}

function addIfMissing(list: string[], value: string): string[] {
  if (list.includes(value)) return list;
  return [...list, value];
}

function applyUrls(
  client: Record<string, unknown>,
  urls: AppUrls
): Record<string, unknown> {
  return {
    ...client,
    callbacks: addIfMissing((client.callbacks as string[]) ?? [], urls.callbackUrl),
    allowed_logout_urls: addIfMissing(
      (client.allowed_logout_urls as string[]) ?? [],
      urls.logoutUrl
    ),
    ...(client.app_type !== "regular_web" && {
      web_origins: addIfMissing((client.web_origins as string[]) ?? [], urls.origin),
    }),
  };
}

async function importFlows(): Promise<void> {
  const flowsDir = join(tenantDir, "flows");

  if (!existsSync(flowsDir)) {
    return;
  }

  const localFiles = readdirSync(flowsDir).filter((f) => f.endsWith(".json"));

  const newFlowNames = new Set(
    localFiles
      .map(
        (f) =>
          JSON.parse(readFileSync(join(flowsDir, f), "utf-8")) as Record<string, unknown>
      )
      .filter((f) => !f.id)
      .map((f) => f.name as string)
  );

  if (newFlowNames.size === 0) {
    return;
  }

  await deployCliPush({
    tenantDir,
    assetType: ["flows"],
    tenantType,
  });

  const tmpDir = mkdtempSync(join(tmpdir(), "aid-import-"));

  try {
    await withToken((token) =>
      dump({
        output_folder: tmpDir,
        format: "directory",
        export_ids: true,
        config: {
          AUTH0_DOMAIN: TENANT_DOMAIN!,
          AUTH0_ACCESS_TOKEN: token,
          AUTH0_INCLUDED_ONLY: ["flows"],
        },
      })
    );

    const tmpFlowsDir = join(tmpDir, "flows");
    const exportedFiles = readdirSync(tmpFlowsDir).filter((f) => f.endsWith(".json"));

    for (const exportedFile of exportedFiles) {
      const exported = JSON.parse(
        readFileSync(join(tmpFlowsDir, exportedFile), "utf-8")
      ) as Record<string, unknown>;

      if (!newFlowNames.has(exported.name as string)) {
        continue;
      }

      const flowId = exported.id as string;
      const flowName = exported.name as string;

      const localFile = localFiles.find((f) => {
        const content = JSON.parse(readFileSync(join(flowsDir, f), "utf-8")) as Record<
          string,
          unknown
        >;
        return content.name === flowName;
      });

      if (!localFile) continue;

      const localFlow = JSON.parse(
        readFileSync(join(flowsDir, localFile), "utf-8")
      ) as Record<string, unknown>;

      writeFileSync(
        join(flowsDir, localFile),
        JSON.stringify({ id: flowId, ...localFlow }, null, 2) + "\n"
      );
      console.log(`[import] Created flow: ${flowName} (${flowId})`);
    }
  } finally {
    rmSync(tmpDir, { recursive: true });
  }
}

async function importForms(): Promise<void> {
  const formsDir = join(tenantDir, "forms");

  if (!existsSync(formsDir)) {
    return;
  }

  const localFiles = readdirSync(formsDir).filter((f) => f.endsWith(".json"));

  const newFormNames = new Set(
    localFiles
      .map(
        (f) =>
          JSON.parse(readFileSync(join(formsDir, f), "utf-8")) as Record<string, unknown>
      )
      .filter((f) => !f.id)
      .map((f) => f.name as string)
  );

  if (newFormNames.size === 0) {
    return;
  }

  await deployCliPush({
    tenantDir,
    assetType: ["forms"],
    tenantType,
  });

  const tmpDir = mkdtempSync(join(tmpdir(), "aid-import-"));

  try {
    await withToken((token) =>
      dump({
        output_folder: tmpDir,
        format: "directory",
        export_ids: true,
        config: {
          AUTH0_DOMAIN: TENANT_DOMAIN!,
          AUTH0_ACCESS_TOKEN: token,
          AUTH0_INCLUDED_ONLY: ["forms"],
        },
      })
    );

    const tmpFormsDir = join(tmpDir, "forms");
    const exportedFiles = readdirSync(tmpFormsDir).filter((f) => f.endsWith(".json"));

    for (const exportedFile of exportedFiles) {
      const exported = JSON.parse(
        readFileSync(join(tmpFormsDir, exportedFile), "utf-8")
      ) as Record<string, unknown>;

      if (!newFormNames.has(exported.name as string)) {
        continue;
      }

      const formId = exported.id as string;
      const formName = exported.name as string;

      const localFile = localFiles.find((f) => {
        const content = JSON.parse(readFileSync(join(formsDir, f), "utf-8")) as Record<
          string,
          unknown
        >;
        return content.name === formName;
      });

      if (localFile) {
        const localForm = JSON.parse(
          readFileSync(join(formsDir, localFile), "utf-8")
        ) as Record<string, unknown>;

        writeFileSync(
          join(formsDir, localFile),
          JSON.stringify({ id: formId, ...localForm }, null, 2) + "\n"
        );
      }

      const actionsDir = join(tenantDir, "actions");
      if (existsSync(actionsDir)) {
        const actionJsonFiles = readdirSync(actionsDir).filter((f) =>
          f.endsWith(".json")
        );
        const placeholder = `%%FORM:${formName}%%`;

        for (const actionJsonFile of actionJsonFiles) {
          const action = JSON.parse(
            readFileSync(join(actionsDir, actionJsonFile), "utf-8")
          ) as Record<string, unknown>;

          const codePath = join(tenantDir, action.code as string);
          if (!existsSync(codePath)) continue;

          const code = readFileSync(codePath, "utf-8");
          if (!code.includes(placeholder)) continue;

          writeFileSync(codePath, code.replaceAll(placeholder, formId));
          console.log(
            `[import] Patched %%FORM:${formName}%% → ${formId} in: ${codePath}`
          );
        }
      }

      console.log(`[import] Created form: ${formName} (${formId})`);
    }
  } finally {
    rmSync(tmpDir, { recursive: true });
  }
}

async function importActionModules(): Promise<void> {
  const modulesDir = join(tenantDir, "action-modules");

  if (!existsSync(modulesDir)) {
    return;
  }

  const localFiles = readdirSync(modulesDir).filter((f) => f.endsWith(".json"));

  const newModules = localFiles
    .map(
      (f) =>
        JSON.parse(readFileSync(join(modulesDir, f), "utf-8")) as Record<string, unknown>
    )
    .filter((m) => !m.id);

  if (newModules.length === 0) {
    return;
  }

  for (const module of newModules) {
    if (module.all_changes_published !== true) {
      throw new Error(
        `Action module "${module.name as string}" must have all_changes_published: true to be imported - it needs a published version before any action can reference it.`
      );
    }
  }

  const newModuleNames = new Set(newModules.map((m) => m.name as string));

  await deployCliPush({
    tenantDir,
    assetType: ["actionModules"],
    tenantType,
  });

  const tmpDir = mkdtempSync(join(tmpdir(), "aid-import-"));

  try {
    await withToken((token) =>
      dump({
        output_folder: tmpDir,
        format: "directory",
        export_ids: true,
        config: {
          AUTH0_DOMAIN: TENANT_DOMAIN!,
          AUTH0_ACCESS_TOKEN: token,
          AUTH0_INCLUDED_ONLY: ["actionModules"],
        },
      })
    );

    const tmpModulesDir = join(tmpDir, "action-modules");
    const exportedFiles = readdirSync(tmpModulesDir).filter((f) => f.endsWith(".json"));

    const actionsDir = join(tenantDir, "actions");
    const actionFiles = existsSync(actionsDir)
      ? readdirSync(actionsDir).filter((f) => f.endsWith(".json"))
      : [];

    for (const exportedFile of exportedFiles) {
      const exported = JSON.parse(
        readFileSync(join(tmpModulesDir, exportedFile), "utf-8")
      ) as Record<string, unknown>;

      const moduleName = exported.name as string;
      if (!newModuleNames.has(moduleName)) {
        continue;
      }

      const moduleId = exported.id as string;
      const versionNumber = exported.latest_version_number as number | undefined;

      const localFile = localFiles.find((f) => {
        const content = JSON.parse(readFileSync(join(modulesDir, f), "utf-8")) as Record<
          string,
          unknown
        >;
        return content.name === moduleName;
      });

      if (!localFile) continue;

      const localModule = JSON.parse(
        readFileSync(join(modulesDir, localFile), "utf-8")
      ) as Record<string, unknown>;

      writeFileSync(
        join(modulesDir, localFile),
        JSON.stringify({ id: moduleId, ...localModule }, null, 2) + "\n"
      );
      console.log(`[import] Created action module: ${moduleName} (${moduleId})`);

      if (!versionNumber) {
        throw new Error(
          `Action module "${moduleName}" (${moduleId}) was created but has no published version. Check that all_changes_published was set before import, then re-run to publish and update the actions that reference it.`
        );
      }

      for (const actionFile of actionFiles) {
        const actionPath = join(actionsDir, actionFile);
        const action = JSON.parse(readFileSync(actionPath, "utf-8")) as Record<
          string,
          unknown
        >;
        const modules = action.modules as
          Array<{ module_name: string; module_version_number: number }> | undefined;

        if (!modules) continue;

        let changed = false;
        const updatedModules = modules.map((m) => {
          if (m.module_name === moduleName && m.module_version_number !== versionNumber) {
            changed = true;
            return { ...m, module_version_number: versionNumber };
          }
          return m;
        });

        if (changed) {
          writeFileSync(
            actionPath,
            JSON.stringify({ ...action, modules: updatedModules }, null, 2) + "\n"
          );
          console.log(
            `[import] Updated ${actionFile} to use ${moduleName}@${versionNumber}`
          );
        }
      }
    }
  } finally {
    rmSync(tmpDir, { recursive: true });
  }
}

async function importActions(): Promise<void> {
  const actionsDir = join(tenantDir, "actions");
  const localFiles = readdirSync(actionsDir).filter((f) => f.endsWith(".json"));

  const newActionNames = new Set(
    localFiles
      .map(
        (f) =>
          JSON.parse(readFileSync(join(actionsDir, f), "utf-8")) as Record<
            string,
            unknown
          >
      )
      .filter((a) => !a.id)
      .map((a) => a.name as string)
  );

  if (newActionNames.size === 0) {
    return;
  }

  await deployCliPush({
    tenantDir,
    assetType: ["actions"],
    tenantType,
  });

  const tmpDir = mkdtempSync(join(tmpdir(), "aid-import-"));

  try {
    await withToken((token) =>
      dump({
        output_folder: tmpDir,
        format: "directory",
        export_ids: true,
        config: {
          AUTH0_DOMAIN: TENANT_DOMAIN!,
          AUTH0_ACCESS_TOKEN: token,
          AUTH0_INCLUDED_ONLY: ["actions"],
        },
      })
    );

    const tmpActionsDir = join(tmpDir, "actions");
    const exportedFiles = readdirSync(tmpActionsDir).filter((f) => f.endsWith(".json"));

    for (const exportedFile of exportedFiles) {
      const exported = JSON.parse(
        readFileSync(join(tmpActionsDir, exportedFile), "utf-8")
      ) as Record<string, unknown>;

      if (!newActionNames.has(exported.name as string)) {
        continue;
      }

      const actionId = exported.id as string;
      const localFile = localFiles.find((f) => {
        const content = JSON.parse(readFileSync(join(actionsDir, f), "utf-8")) as Record<
          string,
          unknown
        >;
        return content.name === exported.name;
      });

      if (!localFile) continue;

      const localAction = JSON.parse(
        readFileSync(join(actionsDir, localFile), "utf-8")
      ) as Record<string, unknown>;

      writeFileSync(
        join(actionsDir, localFile),
        JSON.stringify({ id: actionId, ...localAction }, null, 2) + "\n"
      );
      console.log(`[import] Created action: ${exported.name as string} (${actionId})`);
    }
  } finally {
    rmSync(tmpDir, { recursive: true });
  }
}

async function importClients(): Promise<void> {
  const clientsDir = join(tenantDir, "clients");
  const localFiles = readdirSync(clientsDir).filter((f) => f.endsWith(".json"));

  const newClientNames = new Set(
    localFiles
      .map(
        (f) =>
          JSON.parse(readFileSync(join(clientsDir, f), "utf-8")) as Record<
            string,
            unknown
          >
      )
      .filter((c) => !c.client_id)
      .map((c) => c.name as string)
  );

  if (newClientNames.size === 0) {
    return;
  }

  await deployCliPush({
    tenantDir,
    assetType: ["clients"],
    tenantType,
  });

  const tmpDir = mkdtempSync(join(tmpdir(), "aid-import-"));

  try {
    await withToken((token) =>
      dump({
        output_folder: tmpDir,
        format: "directory",
        export_ids: true,
        config: {
          AUTH0_DOMAIN: TENANT_DOMAIN!,
          AUTH0_ACCESS_TOKEN: token,
          AUTH0_INCLUDED_ONLY: ["clients"],
        },
      })
    );

    const tmpClientsDir = join(tmpDir, "clients");
    const exportedFiles = readdirSync(tmpClientsDir).filter((f) => f.endsWith(".json"));

    for (const exportedFile of exportedFiles) {
      const exported = JSON.parse(
        readFileSync(join(tmpClientsDir, exportedFile), "utf-8")
      ) as Record<string, unknown>;

      if (!newClientNames.has(exported.name as string)) {
        continue;
      }

      const clientId = exported.client_id as string;

      // Find and remove the local file for this client (may have a different filename)
      const localFile = localFiles.find((f) => {
        const content = JSON.parse(readFileSync(join(clientsDir, f), "utf-8")) as Record<
          string,
          unknown
        >;
        return content.name === exported.name;
      });

      if (localFile && localFile !== exportedFile) {
        rmSync(join(clientsDir, localFile));
      }

      // Copy the exported file (with client_id) to the local clients directory
      writeFileSync(
        join(clientsDir, exportedFile),
        readFileSync(join(tmpClientsDir, exportedFile))
      );

      let client = JSON.parse(
        readFileSync(join(clientsDir, exportedFile), "utf-8")
      ) as Record<string, unknown>;

      client = applyUrls(
        client,
        buildAppUrls(`http://localhost:${localAppPort}`, clientId)
      );

      if (deployedAppBaseUrl) {
        client = applyUrls(client, buildAppUrls(deployedAppBaseUrl, clientId));
      }

      writeFileSync(
        join(clientsDir, exportedFile),
        JSON.stringify(client, null, 2) + "\n"
      );
      console.log(`[import] Created client: ${exported.name as string} (${clientId})`);
    }
  } finally {
    rmSync(tmpDir, { recursive: true });
  }

  await deployCliPush({
    tenantDir,
    assetType: ["clients"],
    tenantType,
  });
}

const specialTypes = new Set(["actionModules", "actions", "clients", "flows", "forms"]);

if (selectedTypes.includes("flows")) {
  await importFlows();
}

if (selectedTypes.includes("forms")) {
  await importForms();
}

if (selectedTypes.includes("actionModules")) {
  await importActionModules();
}

if (selectedTypes.includes("actions")) {
  await importActions();
}

if (selectedTypes.includes("clients")) {
  await importClients();
}

const remainingTypes = selectedTypes.filter((t) => !specialTypes.has(t));
if (remainingTypes.length > 0) {
  await deployCliPush({
    tenantDir,
    assetType: remainingTypes,
    tenantType,
  });
}
