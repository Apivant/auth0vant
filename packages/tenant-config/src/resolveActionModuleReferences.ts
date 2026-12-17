import { strict as assert } from "node:assert";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

interface LocalActionModuleReference {
  module_name?: unknown;
  module_version_number?: unknown;
}

// A local Action file's modules[] entries store only { module_name, module_version_number? } -
// never module_id/module_version_id (see packages/core/src/management-api/actions/exportFields.ts
// and actions-modules/README.md's "Version reconciliation"). This resolves each one against the
// live tenant right before a create/update call, mirroring auth0-deploy-cli's own
// enrichActionWithModuleIds (confirmed with the user, 2026-12-11): look the module up by name,
// list its published versions, and settle on a real module_id/module_version_id. When
// module_version_number is omitted locally, the module's current latest published version is used
// instead - the real number actually used reaches local disk "for free" afterward, since the
// create/update response echoes back whatever version was resolved and
// actions/exportFields.ts strips the ids back out before that response is ever written to a local
// file. Nothing here writes to disk itself.
//
// A record with no modules[] (most Actions) is returned unchanged, with no API calls made.
export async function resolveActionModuleReferences(
  api: Auth0ManagementApiClient,
  record: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const modules = record.modules;
  if (!Array.isArray(modules) || modules.length === 0) return record;

  const allModules = await api.actionModules.list();
  const resolved = [];
  for (const reference of modules as LocalActionModuleReference[]) {
    resolved.push(await resolveOneReference(api, allModules, reference));
  }
  return { ...record, modules: resolved };
}

async function resolveOneReference(
  api: Auth0ManagementApiClient,
  allModules: Record<string, unknown>[],
  reference: LocalActionModuleReference
): Promise<Record<string, unknown>> {
  const moduleName = reference.module_name;
  assert(
    typeof moduleName === "string" && moduleName.length > 0,
    `An action's "modules[]" entry is missing "module_name".`
  );

  const module = allModules.find((candidate) => candidate.name === moduleName);
  assert(
    module,
    `Action module "${moduleName}" doesn't exist in this tenant - import/push it before ` +
      `pushing an action that references it.`
  );
  const moduleId = module.id as string;

  const versions = await api.actionModules.listVersions(moduleId);
  assert(
    versions.length > 0,
    `Action module "${moduleName}" has never been published - publish a version before ` +
      `pushing an action that references it.`
  );

  const requestedVersionNumber = reference.module_version_number;
  assert(
    requestedVersionNumber === undefined || typeof requestedVersionNumber === "number",
    `An action's "modules[]" entry for "${moduleName}" has a non-numeric "module_version_number".`
  );
  const versionNumber =
    requestedVersionNumber ??
    Math.max(...versions.map((version) => version.version_number as number));

  const version = versions.find(
    (candidate) => candidate.version_number === versionNumber
  );
  assert(
    version,
    `Action module "${moduleName}" has no published version ${versionNumber}.`
  );

  return {
    module_name: moduleName,
    module_id: moduleId,
    module_version_number: versionNumber,
    module_version_id: version.id as string,
  };
}
