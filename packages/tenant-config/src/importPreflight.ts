import {
  printWarning,
  readAllTenantEnvValues,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import type { EntityDefinition } from "./entityRegistry.js";
import { findPlaceholderNames } from "./keywordPlaceholders.js";
import { readEntityRecord, writeEntityRecord } from "./localEntityFiles.js";
import { stubMissingEnvValues } from "./pendingPlaceholders.js";

interface SecretEntry {
  name?: unknown;
  value?: unknown;
}

// Scaffoldable means "nothing meaningful written yet" - missing, undefined, or a blank string. Any
// non-empty string value is left alone either way, whether it's a real secret already typed in or
// already using the ##NAME## placeholder convention - both already have something, so there's
// nothing for this to offer.
function isScaffoldable(entry: unknown): entry is SecretEntry & { name: string } {
  if (!entry || typeof entry !== "object") return false;
  const { name, value } = entry as SecretEntry;
  if (typeof name !== "string") return false;
  return !(typeof value === "string" && value !== "");
}

// A secret declared by name but never actually authored a value for (as opposed to one already
// using the ##NAME## placeholder convention, or one with a real value) - the gap the user pointed
// at directly: "look for secret keys without values... note that no value is present and offer to
// create the keyword replacement values." Only ever meaningful for entity.hasSecrets entities
// (actions/action-modules) - a no-op otherwise, including when `secrets` isn't an array at all.
// `autoDecline` (push's own --yes, generate's own --import) skips every confirm and leaves each
// blank secret alone - there's no way to supply an env var name non-interactively, so "don't ask"
// can only ever mean "don't scaffold," never "scaffold with some guessed name."
export async function offerToScaffoldBlankSecrets(
  prompts: PromptSession,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  autoDecline = false
): Promise<void> {
  if (!entity.hasSecrets || autoDecline) return;

  const record = await readEntityRecord(tenantDir, entity, baseFileName);
  const secrets = record.secrets;
  if (!Array.isArray(secrets)) return;

  let changed = false;
  const updated = [];
  for (const entry of secrets) {
    if (!isScaffoldable(entry)) {
      updated.push(entry);
      continue;
    }

    const createPlaceholder = await prompts.confirm(
      `Secret "${entry.name}" in "${entity.name}/${baseFileName}" has no value yet - create a ` +
        `keyword placeholder for it?`
    );
    if (!createPlaceholder) {
      updated.push(entry);
      continue;
    }

    const defaultName = entry.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
    const nameInput = await prompts.text(
      `Env var name for this secret (default: ${defaultName})`
    );
    const placeholderName = nameInput || defaultName;
    updated.push({ ...entry, value: `##${placeholderName}##` });
    changed = true;
  }

  if (!changed) return;
  await writeEntityRecord(
    tenantDir,
    entity,
    { ...record, secrets: updated },
    baseFileName
  );
}

// Pre-flight check before import/push ever calls the API for one record. keywordPlaceholders.ts's
// resolvePlaceholders hard-throws the moment any ##NAME## has no real value set in .env - correct
// deep inside the actual create/update call (never silently send a blank secret), but a poor
// experience as the first thing a user sees from generate's "import this now?" offer or
// `push --import`: it crashes the whole run instead of saying clearly what to fill in first. Reads
// whatever's on disk now (so a placeholder offerToScaffoldBlankSecrets just added above is
// included), stubs a blank entry for anything missing (see pendingPlaceholders.ts - never
// overwrites a value already there), warns, and tells the caller whether it's safe to proceed.
export async function checkPlaceholderEnvValues(
  tenantDir: string,
  tenantName: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<boolean> {
  const record = await readEntityRecord(tenantDir, entity, baseFileName);
  const names = findPlaceholderNames(record);
  if (names.size === 0) return true;

  const env = await readAllTenantEnvValues(tenantDir);
  const missing = [...names].filter((name) => !env[name]).sort();
  if (missing.length === 0) return true;

  await stubMissingEnvValues(tenantDir, missing);
  printWarning(
    `"${entity.name}/${baseFileName}" references ${missing.length} env var` +
      `${missing.length === 1 ? "" : "s"} with no real value yet in tenants/${tenantName}/.env - ` +
      `fill ${missing.length === 1 ? "it" : "them"} in before importing: ${missing.join(", ")}`
  );
  return false;
}

// The combined pre-flight run before any import attempt - offers to scaffold placeholders for any
// truly-blank secrets first, then checks (and reports on) whatever placeholders end up referenced,
// old or freshly-scaffolded alike. Returns false when the caller should skip importing this file
// this run (something still needs a real value in .env).
export async function runImportPreflightChecks(
  prompts: PromptSession,
  tenantDir: string,
  tenantName: string,
  entity: EntityDefinition,
  baseFileName: string,
  autoDecline = false
): Promise<boolean> {
  await offerToScaffoldBlankSecrets(
    prompts,
    tenantDir,
    entity,
    baseFileName,
    autoDecline
  );
  return checkPlaceholderEnvValues(tenantDir, tenantName, entity, baseFileName);
}
