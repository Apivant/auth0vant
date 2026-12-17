import { strict as assert } from "node:assert";
import { join } from "node:path";
import {
  createFileCache,
  createManagementApiClient,
  decodeJwtPayload,
  getClientCredentialsToken,
  listTenantDirectories,
  loadTenantEnvFile,
  PromptSession,
  printStepInfo,
  readTenantEnv,
  type ExistingTenant,
  type TenantType,
  type TokenCache,
} from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { resolveTenantDomain } from "./resolveTenantDomain.js";
import { resolveTenantType } from "./resolveTenantType.js";

export interface TenantContext {
  tenantName: string;
  tenantDir: string;
  api: Auth0ManagementApiClient;
}

// Resolves which tenant to operate on: the given name if one was passed (validated against what
// actually exists), the only tenant directory if there's just one, or null to signal that the
// caller needs to prompt - kept separate from that prompt so the decision itself is testable
// without driving a real one.
export function pickTenantName(
  tenants: ExistingTenant[],
  explicitName?: string
): string | null {
  if (explicitName) {
    assert(
      tenants.some((tenant) => tenant.name === explicitName),
      `No tenant directory found matching "${explicitName}"`
    );
    return explicitName;
  }
  assert(tenants.length > 0, "No tenant directories found.");
  return tenants.length === 1 ? tenants[0].name : null;
}

export interface BootstrapTenantOptions {
  // Set by a command that writes to the tenant (push, generate --import, watch) - rejects
  // anything but a PUSH or DELETE tenant outright, before a client is even built, rather than
  // letting whatever write call comes first fail however the API happens to fail it. pull leaves
  // this unset: it only ever reads, so it works against any tenant type. Tenant types form a
  // hierarchy - PULL can only read; PUSH can read and write; DELETE can read, write, and
  // permanently delete - so this is satisfied by either PUSH or DELETE, never just PULL.
  requireWriteAccess?: boolean;
  // Set by delete - rejects anything but a DELETE tenant outright, before a client is even
  // built. The top of the hierarchy: only DELETE itself satisfies this, since allowing permanent
  // deletes is strictly more than what PUSH grants.
  requireDeleteAccess?: boolean;
}

// Separated from bootstrapTenant so the check itself is testable without driving a real token
// fetch - takes just what it needs to decide, not the whole TenantContext. tenantType comes from
// resolveTenantType (tenants/<name>/.auth0vant.json's "tenant_type"), not .env. Satisfied by
// either PUSH or DELETE - see BootstrapTenantOptions's own comment on the hierarchy.
export function assertWriteAccess(
  tenantName: string,
  tenantType: TenantType | undefined
): void {
  assert(
    tenantType,
    `tenants/${tenantName}/.auth0vant.json is missing or has an invalid "tenant_type" ` +
      `(expected "PUSH", "PULL", or "DELETE")`
  );
  assert(
    tenantType === "PUSH" || tenantType === "DELETE",
    `"${tenantName}" is a ${tenantType} tenant - this command writes to the tenant, so it ` +
      `needs a PUSH or DELETE tenant. Change "tenant_type" in tenants/${tenantName}/.auth0vant.json ` +
      `if this tenant should allow writes.`
  );
}

// Same shape as assertWriteAccess, for the one command (delete) that's allowed to permanently
// remove records - kept as its own check, rather than folded into assertWriteAccess, so a PUSH
// tenant never accidentally qualifies for deletes just because it already allows writes. The top
// of the hierarchy: unlike assertWriteAccess, nothing else satisfies this - DELETE is strictly
// more permissive than PUSH, not the other way around.
export function assertDeleteAccess(
  tenantName: string,
  tenantType: TenantType | undefined
): void {
  assert(
    tenantType,
    `tenants/${tenantName}/.auth0vant.json is missing or has an invalid "tenant_type" ` +
      `(expected "PUSH", "PULL", or "DELETE")`
  );
  assert(
    tenantType === "DELETE",
    `"${tenantName}" is a ${tenantType} tenant - this command permanently deletes records, so ` +
      `it needs a DELETE tenant. Change "tenant_type" in tenants/${tenantName}/.auth0vant.json ` +
      `if this tenant should allow deletes.`
  );
}

// Whether a tenant of the given type satisfies a command's required access level - the same
// hierarchy assertWriteAccess/assertDeleteAccess enforce, but as a predicate rather than an
// assertion, so resolveTenantDirectory can filter the interactive picker down to only tenants the
// command could actually operate on, instead of only failing after one's already been chosen.
export function tenantSatisfiesAccess(
  tenantType: TenantType | undefined,
  requiredAccess: BootstrapTenantOptions
): boolean {
  if (requiredAccess.requireDeleteAccess) return tenantType === "DELETE";
  if (requiredAccess.requireWriteAccess) {
    return tenantType === "PUSH" || tenantType === "DELETE";
  }
  return true;
}

// A token's own granted scopes, decoded straight from its `scope` claim - gives the identical
// answer whether the token just came from a fresh fetch or from bootstrapTenant's on-disk cache;
// nothing about this depends on which. Exported (not just used by hasWriteScope below) since
// bootstrapTenant also passes this same list into createManagementApiClient's `scopes`, so every
// entity call it makes is checked against this token's real scopes instead of skipping the check
// entirely - see createManagementApiClient's own comment on why that matters.
export function decodeTokenScopes(token: string): string[] {
  const { scope } = decodeJwtPayload(token) as { scope?: string };
  return scope ? scope.split(" ") : [];
}

// Whether a token's own granted scopes include anything beyond read-only. Ported from the legacy
// deploy path's hasNonReadScope (src/utils/deploy-cli/push-deploy.ts).
function hasWriteScope(token: string): boolean {
  return decodeTokenScopes(token).some((s) => !s.startsWith("read:"));
}

// Fetches a token via `fetchToken` (already cache-aware - see getClientCredentialsToken), retrying
// once, after clearing the cache, if the token that came back is missing a write scope this
// command needs. A cached token can be stale with respect to scopes well before its own expiry -
// the M2M application's grants may have changed since it was cached (e.g. delete scopes added
// after a tenant switched to DELETE) - so a scope failure shouldn't be taken as final until a
// genuinely fresh token has also been checked. Separated from bootstrapTenant so the retry
// decision is testable without driving a real token fetch.
export async function fetchTokenWithScopeRetry(
  fetchToken: () => Promise<string>,
  cache: TokenCache,
  needsWriteScope: boolean
): Promise<string> {
  const token = await fetchToken();
  if (!needsWriteScope || hasWriteScope(token)) return token;

  cache.clear();
  return fetchToken();
}

// Separated from bootstrapTenant so the check itself is testable without driving a real token
// fetch. Catches a mismatch assertWriteAccess/assertDeleteAccess can't see: tenants/<name>/.env
// declares an allowed tenant_type (so that check already passed), but the M2M application's own
// granted scopes turn out to be read-only - stale credentials, or a grant pared back after .env
// was set up. Without this, the first real write/delete would fail deep inside an entity call
// with a less obvious insufficient_scope error instead of a clear message naming the actual
// cause. `tenantTypeLabel` only changes the wording - bootstrapTenant passes the tenant's real
// resolved type; the "PUSH" default just keeps this usable from a test without a third argument.
export function assertTokenHasWriteScope(
  tenantName: string,
  token: string,
  tenantTypeLabel: "PUSH" | "DELETE" = "PUSH"
): void {
  assert(
    hasWriteScope(token),
    `"${tenantName}" is a ${tenantTypeLabel} tenant but the management API token only has read ` +
      `scopes - check the M2M application's grants for tenants/${tenantName}/.env's ` +
      `M2M_CLIENT_ID.`
  );
}

export interface TenantDirectory {
  tenantName: string;
  tenantDir: string;
}

// Resolves which tenant directory to operate on - the given name, the only one that exists, or
// a prompt - without touching the tenant's .env or building an API client. Shared by
// bootstrapTenant (which needs both of those next) and any command that only reads local files,
// like validate.
export async function resolveTenantDirectory(
  tenantsRoot: string,
  prompts: PromptSession,
  explicitName?: string,
  // Lets a caller name what the tenant is being selected for (e.g. clone's "Select a tenant to
  // clone:") instead of the generic default every other command is fine with.
  selectLabel = "Select a tenant:",
  // Set by a command that requires PUSH/DELETE or DELETE access (push, watch, delete) - hides
  // any tenant that wouldn't satisfy it from the picker, rather than letting the command fail
  // only after a now-wrong tenant's already been chosen. Has no effect on an explicit
  // --tenant name - that still goes through unfiltered, so assertWriteAccess/assertDeleteAccess
  // can give its own clear error.
  requiredAccess?: BootstrapTenantOptions
): Promise<TenantDirectory> {
  const tenants = await listTenantDirectories(tenantsRoot);

  const candidates =
    !explicitName && requiredAccess
      ? tenants.filter((tenant) =>
          tenantSatisfiesAccess(
            resolveTenantType(join(tenantsRoot, tenant.name)),
            requiredAccess
          )
        )
      : tenants;

  const hiddenCount = tenants.length - candidates.length;
  if (hiddenCount > 0) {
    const label = requiredAccess?.requireDeleteAccess ? "non-delete" : "non-push";
    printStepInfo(
      `${hiddenCount} ${label} tenant${hiddenCount === 1 ? "" : "s"} hidden.`
    );
  }

  const tenantName =
    pickTenantName(candidates, explicitName) ??
    (await prompts.select(
      selectLabel,
      candidates.map((tenant) => ({ label: tenant.name, value: tenant.name }))
    ));

  return { tenantName, tenantDir: join(tenantsRoot, tenantName) };
}

// Resolves a tenant and builds a Management API client authenticated for it - every
// tenant-config command's starting point.
export async function bootstrapTenant(
  tenantsRoot: string,
  prompts: PromptSession,
  explicitName?: string,
  options?: BootstrapTenantOptions
): Promise<TenantContext> {
  const { tenantName, tenantDir } = await resolveTenantDirectory(
    tenantsRoot,
    prompts,
    explicitName,
    undefined,
    options
  );
  // Loads the whole .env file into process.env - not just the TENANT_* /M2M_* keys readTenantEnv
  // parses below - so anything downstream that reads an env var directly (e.g. a
  // CLIENT_ID_<id>_SECRET) sees this tenant's values instead of falling back to a default. The
  // local port and deployed URL aren't among these - they come from the project's own root
  // .auth0vant.json (loadProjectConfig), independent of whichever tenant this resolves.
  loadTenantEnvFile(tenantDir);
  const env = await readTenantEnv(tenantDir);
  const domain = resolveTenantDomain(tenantDir);
  assert(
    domain,
    `Could not resolve a domain for tenant "${tenantName}" - checked resource-servers/ ` +
      `and .auth0vant.json. Run \`init\` first.`
  );
  assert(env.M2M_CLIENT_ID, `tenants/${tenantName}/.env is missing M2M_CLIENT_ID`);
  assert(
    env.M2M_CLIENT_SECRET,
    `tenants/${tenantName}/.env is missing M2M_CLIENT_SECRET`
  );
  // Narrowed local bindings, not env.M2M_CLIENT_ID/SECRET directly - the asserts above don't
  // narrow a property read lazily from inside fetchTokenWithScopeRetry's retry closure below.
  const clientId = env.M2M_CLIENT_ID;
  const clientSecret = env.M2M_CLIENT_SECRET;

  // Resolved once - reused below both for the access checks themselves and (once one of those
  // has passed) as the real label in assertTokenHasWriteScope's message, instead of a hardcoded
  // guess that would misname a DELETE tenant running a push-level command.
  const tenantType = resolveTenantType(tenantDir);
  if (options?.requireWriteAccess) {
    assertWriteAccess(tenantName, tenantType);
  }
  if (options?.requireDeleteAccess) {
    assertDeleteAccess(tenantName, tenantType);
  }

  // Same on-disk cache the legacy scripts use (tenants/<name>/.management-token.json) - a fresh
  // token is only fetched once it actually expires, instead of on every command invocation. If
  // this command needs a write/delete scope, a cached token missing one gets exactly one retry
  // against a freshly-cleared cache before that's treated as a real credentials problem - see
  // fetchTokenWithScopeRetry.
  const cache = createFileCache(join(tenantDir, ".management-token.json"));
  const token = await fetchTokenWithScopeRetry(
    () => getClientCredentialsToken(domain, clientId, clientSecret, { cache }),
    cache,
    Boolean(options?.requireWriteAccess || options?.requireDeleteAccess)
  );

  if (options?.requireWriteAccess || options?.requireDeleteAccess) {
    // Guaranteed "PUSH" or "DELETE" here - assertWriteAccess/assertDeleteAccess above already
    // rejected anything else, a fact the type checker can't carry across those separate calls.
    assertTokenHasWriteScope(tenantName, token, tenantType as "PUSH" | "DELETE");
  }

  const api = createManagementApiClient({
    domain,
    token,
    scopes: decodeTokenScopes(token),
  });

  return { tenantName, tenantDir, api };
}
