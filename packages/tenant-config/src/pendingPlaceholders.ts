import {
  readAllTenantEnvValues,
  writeTenantEnvValue,
} from "auth0vant/packages/core/src/index.js";

// Adds a blank entry to a tenant's .env for every name in `placeholderNames` that isn't already a
// key there - never overwrites one that's already present (a value the user already filled in, or
// a previous run's own blank stub, is never clobbered). Returns the names actually added (sorted),
// not every name passed in - shared by clone (stubs every ##NAME## a clone just copied over) and
// import's own pre-flight check (keywordPlaceholders.ts's resolvePlaceholders hard-throws on a
// missing one instead of saying so clearly up front - see importPreflight.ts).
export async function stubMissingEnvValues(
  tenantDir: string,
  placeholderNames: Iterable<string>
): Promise<string[]> {
  const existing = await readAllTenantEnvValues(tenantDir);
  const added: string[] = [];
  for (const name of placeholderNames) {
    if (name in existing) continue;
    await writeTenantEnvValue(tenantDir, name, "");
    added.push(name);
  }
  added.sort();
  return added;
}
