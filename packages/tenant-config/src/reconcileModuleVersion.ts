import { strict as assert } from "node:assert";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "./entityRegistry.js";
import { findEntityDefinition } from "./entityRegistry.js";
import {
  localFileNames,
  readEntityRecord,
  writeEntityRecord,
} from "./localEntityFiles.js";
import { pushSingleFile } from "./pushEntity.js";

// Only module_name/module_version_number ever live in a local Action file - module_id/
// module_version_id are resolved live against the tenant on every push/import instead (see
// resolveActionModuleReferences.ts and packages/core/src/management-api/actions/exportFields.ts),
// never hand-written here.
interface ActionModuleReference {
  module_name?: string;
  module_version_number?: number;
}

function findModuleReference(
  record: Record<string, unknown>,
  moduleName: string
): ActionModuleReference | undefined {
  const modules = record.modules;
  if (!Array.isArray(modules)) return undefined;
  return (modules as ActionModuleReference[]).find((m) => m?.module_name === moduleName);
}

// Every local Action referencing the named module, regardless of which version - shared by both
// reconciliation flows below, each of which then applies its own filter (a stale version number,
// or none at all for a deletion) on top.
async function findReferencingActions(
  tenantDir: string,
  actionsEntity: EntityDefinition,
  moduleName: string
): Promise<{ baseFileName: string; record: Record<string, unknown> }[]> {
  const matches: { baseFileName: string; record: Record<string, unknown> }[] = [];
  for (const baseFileName of await localFileNames(tenantDir, actionsEntity)) {
    const record = await readEntityRecord(tenantDir, actionsEntity, baseFileName);
    if (findModuleReference(record, moduleName)) matches.push({ baseFileName, record });
  }
  return matches;
}

// After an action-modules push publishes a new version (entityRegistry.ts's publishAfterWrite
// hook), a referencing Action's `modules[].module_version_number` goes stale - auth0-deploy-cli
// had no choice but to bump this on every push; here, the user is asked once, covering every
// affected local Action at once (confirmed with the user, 2026-12-06) rather than silently
// rewriting Actions nobody asked to change. A "yes" bumps the reference to the new version and
// redeploys that Action unconditionally - independent of its own local `deployed` flag, since the
// whole point is making the new module version actually live. Only the version *number* is
// written here - pushSingleFile's own resolveReferences hook resolves the real module_id/
// module_version_id live, right before the push this function already makes (confirmed with the
// user, 2026-12-11) - this function has no need to know either id itself.
export async function reconcileActionModuleVersion(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  moduleName: string,
  newVersion: { versionNumber: number },
  options: { skipConfirm: boolean }
): Promise<string[]> {
  const actionsEntity = findEntityDefinition("actions");
  assert(actionsEntity, 'No "actions" entity registered.');

  const matches = (
    await findReferencingActions(tenantDir, actionsEntity, moduleName)
  ).filter(
    ({ record }) =>
      findModuleReference(record, moduleName)?.module_version_number !==
      newVersion.versionNumber
  );

  if (matches.length === 0) return [];

  if (!options.skipConfirm) {
    prompts.print(
      `Action module "${moduleName}" published version ${newVersion.versionNumber} - ` +
        `${matches.length} action(s) still reference an older version: ` +
        `${matches.map((m) => m.baseFileName).join(", ")}`
    );
    const proceed = await prompts.confirm(
      `Update and redeploy ${matches.length === 1 ? "it" : "all of them"} to version ${newVersion.versionNumber}?`
    );
    if (!proceed) return [];
  }

  const updatedFiles: string[] = [];
  for (const { baseFileName, record } of matches) {
    const modules = (record.modules as ActionModuleReference[]).map((m) =>
      m.module_name === moduleName
        ? { ...m, module_version_number: newVersion.versionNumber }
        : m
    );
    await writeEntityRecord(
      tenantDir,
      actionsEntity,
      { ...record, modules },
      baseFileName
    );
    const { filePath } = await pushSingleFile(
      api,
      tenantDir,
      actionsEntity,
      baseFileName
    );
    await api.actions.deploy(record[actionsEntity.identifierField!] as string);
    updatedFiles.push(filePath);
  }

  return updatedFiles;
}

// Pulls the new version's number/id out of entity.publishAfterWrite's raw response (action-
// modules' publishVersion receipt) before handing off to reconcileActionModuleVersion above - kept
// separate so that function's own signature stays in terms of plain values, not "whatever shape
// the API happens to return."
export async function reconcileAfterModulePublish(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  moduleName: string,
  publishResponse: Record<string, unknown>,
  options: { skipConfirm: boolean }
): Promise<string[]> {
  const versionNumber = publishResponse.version_number;
  assert(
    typeof versionNumber === "number",
    `Publish response for action module "${moduleName}" is missing "version_number".`
  );

  return reconcileActionModuleVersion(
    api,
    tenantDir,
    prompts,
    moduleName,
    { versionNumber },
    options
  );
}

// After an action module is deleted (deleteEntity.ts's deleteSingleFile, or an orphaned remote
// record via deleteRemoteRecords), a referencing Action's `modules[]` entry points at a module
// that no longer exists - left alone, that Action would fail the next time it's pushed or
// deployed. Mirrors reconcileActionModuleVersion's UX (confirmed with the user, 2026-12-06): one
// confirmation covering every affected local Action, and a "yes" removes the reference entirely
// (rather than bumping it) from each one, pushes, and redeploys unconditionally - same reasoning
// as the version-bump case, independent of that Action's own `deployed` flag. A "no" leaves every
// affected Action exactly as it was, stale reference and all.
export async function reconcileActionModuleDeletion(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  moduleName: string,
  options: { skipConfirm: boolean }
): Promise<string[]> {
  const actionsEntity = findEntityDefinition("actions");
  assert(actionsEntity, 'No "actions" entity registered.');

  const matches = await findReferencingActions(tenantDir, actionsEntity, moduleName);
  if (matches.length === 0) return [];

  if (!options.skipConfirm) {
    prompts.print(
      `Action module "${moduleName}" was deleted - ${matches.length} action(s) still ` +
        `reference it: ${matches.map((m) => m.baseFileName).join(", ")}`
    );
    const proceed = await prompts.confirm(
      `Remove the reference and redeploy ${matches.length === 1 ? "it" : "all of them"}? ` +
        `("No" leaves ${matches.length === 1 ? "it" : "them"} alone)`
    );
    if (!proceed) return [];
  }

  const updatedFiles: string[] = [];
  for (const { baseFileName, record } of matches) {
    const modules = (record.modules as ActionModuleReference[]).filter(
      (m) => m.module_name !== moduleName
    );
    await writeEntityRecord(
      tenantDir,
      actionsEntity,
      { ...record, modules },
      baseFileName
    );
    const { filePath } = await pushSingleFile(
      api,
      tenantDir,
      actionsEntity,
      baseFileName
    );
    await api.actions.deploy(record[actionsEntity.identifierField!] as string);
    updatedFiles.push(filePath);
  }

  return updatedFiles;
}
