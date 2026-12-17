import { strict as assert } from "node:assert";
import { join } from "node:path";
import {
  buildDashboardUrl,
  createFileCache,
  createManagementApiClient,
  getClientCredentialsTokenResponse,
  printCallout,
  printStepDone,
  printStepInfo,
  printWarning,
  type PromptSession,
  type TenantType,
} from "auth0vant/packages/core/src/index.js";
import { computeRequiredManagementScopes } from "./requiredManagementScopes.js";

// Must match clientCredentials.ts's own default audience exactly, since that's the token this
// tool's own commands actually request - there's no shared constant for this today, so it's kept
// in sync by hand.
function managementApiAudience(domain: string): string {
  return `https://${domain}/api/v2/`;
}

// What this tool itself needs, on top of whatever computeRequiredManagementScopes says the
// tenant type/entities need, just to run this very check - without both of these on the current
// token, listing or patching the M2M application's own client grant would 403 (or throw
// client-side, via requireScopes) before getting anywhere near the real diff.
const SCOPES_NEEDED_TO_FIX = ["read:client_grants", "update:client_grants"];

export interface FixClientGrantScopesParams {
  domain: string;
  clientId: string;
  clientSecret: string;
  tenantType: TenantType;
  prompts: PromptSession;
  // Needed only to clear tenants/<name>/.management-token.json after an actual scope change -
  // a cached token's `scope` claim reflects whatever the grant was when it was issued, so it'd
  // otherwise keep reporting the pre-fix scopes until it naturally expires.
  tenantDir: string;
}

// Shared by `init` (run automatically right after an M2M application's credentials are verified)
// and `fix client-grant-scopes` (run on demand against an already-configured tenant) - same
// check, same prompt, same patch, so the two can never quietly drift apart. Never throws on a
// recoverable condition (missing prerequisite scope, grant already correct, user declines) -
// each of those just prints and returns, since neither caller should abort the rest of their own
// flow over this.
export async function fixClientGrantScopes(
  params: FixClientGrantScopesParams
): Promise<void> {
  const { domain, clientId, clientSecret, tenantType, prompts, tenantDir } = params;

  // A fresh token, not a cached one - this needs the application's *current* granted scopes,
  // and a stale cached token could still be read as missing a scope that's since been added by
  // hand in the Dashboard (or vice versa).
  const { access_token: token, scope } = await getClientCredentialsTokenResponse(
    domain,
    clientId,
    clientSecret
  );
  const currentTokenScopes = scope ? scope.split(" ").filter(Boolean) : [];

  const missingToFix = SCOPES_NEEDED_TO_FIX.filter(
    (s) => !currentTokenScopes.includes(s)
  );
  if (missingToFix.length > 0) {
    printCallout([
      `This M2M application is missing ${missingToFix.join(" and ")} - without ` +
        `${missingToFix.length === 1 ? "it" : "both"}, this tool can't check or adjust its own ` +
        "client grant's scopes.",
      "",
      `Add ${missingToFix.length === 1 ? "it" : "them"} on this application's APIs tab:`,
      "",
      `${buildDashboardUrl(domain)}/applications/${clientId}/apis`,
      "",
      "Then run this again.",
    ]);
    return;
  }

  const api = createManagementApiClient({
    domain,
    token,
    scopes: currentTokenScopes,
  });

  const audience = managementApiAudience(domain);
  const grants = await api.clientGrants.list({ client_id: clientId, audience });
  assert(
    grants.length > 0,
    `No client grant found for this application against "${audience}" - authorize it for the ` +
      "Auth0 Management API on its APIs tab in the Dashboard first."
  );
  assert(
    grants.length === 1,
    `Found ${grants.length} client grants for this application against "${audience}" - expected ` +
      "exactly one. Resolve the duplicate in the Dashboard before running this again."
  );
  const grant = grants[0]!;

  const currentScopes = [...(grant.scope ?? [])].sort();
  const requiredScopes = computeRequiredManagementScopes(tenantType);

  const toAdd = requiredScopes.filter((s) => !currentScopes.includes(s));
  const toRemove = currentScopes.filter((s) => !requiredScopes.includes(s));

  if (toAdd.length === 0 && toRemove.length === 0) {
    printStepDone("Client grant scopes already match what this tool needs.");
    return;
  }

  printWarning(
    `This application's client grant scopes don't match what a ${tenantType} tenant managing ` +
      "every entity this tool supports needs:"
  );
  if (toAdd.length > 0) printStepInfo(`  + ${toAdd.join(", ")}`);
  if (toRemove.length > 0) printStepInfo(`  - ${toRemove.join(", ")}`);

  const proceed = await prompts.confirm("Update this client grant's scopes now?");
  if (!proceed) {
    printStepInfo("Skipped - scopes left as-is.");
    return;
  }

  assert(grant.id, "Client grant is missing its own id.");
  await api.clientGrants.update(grant.id, { scope: requiredScopes });

  // The cached token (if any) was issued against the old scopes - clearing it forces the next
  // command to fetch a fresh one that actually reflects what was just granted.
  createFileCache(join(tenantDir, ".management-token.json")).clear();

  printStepDone(`Updated client grant scopes for this ${tenantType} tenant.`);
}
