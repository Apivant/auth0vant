import process from "node:process";
import { loadProjectConfig } from "auth0vant/packages/core/src/index.js";

// error_page.url is a single string Auth0's own servers redirect users to directly - unlike
// client callback/logout/origin URLs (see entityRegistry.ts's "clients" afterCreate), which get
// both a localhost dev URL and a deployed URL added simultaneously (a browser can hit either
// during dev), pointing this at localhost would be unreachable from Auth0's servers. So it only
// ever resolves to the deployed app's own URL, never localhost, and throws rather than silently
// falling back to something unreachable when none is configured.
export function resolveErrorPageUrl(tenantDir: string): string {
  const { deployedAppBaseUrl } = loadProjectConfig(process.cwd());
  if (!deployedAppBaseUrl) {
    throw new Error(
      `"pages" entity (${tenantDir}) has no html sidecar, so it's in URL mode, but no ` +
        `"deployed_app_base_url" is configured in .auth0vant.json to derive error_page.url from. ` +
        `Set one, or add a Liquid template at pages/error-page.liquid to use HTML mode instead.`
    );
  }
  return `${deployedAppBaseUrl}/error-page`;
}

// The "pages" entity's beforeUpdate. Mode is signaled purely by whether record.html is a real
// string - which readEntityRecord only sets when pages/error-page.liquid actually exists on disk
// (see localEntityFiles.ts) - no separate "mode" field is stored at all.
//
// Liquid mode (html present): pushed as-is, minus any stale "url" a prior URL-mode push or pull
// left behind - Auth0 treats html/url as mutually exclusive, so a leftover url should never
// silently coexist with a freshly-authored template.
//
// URL mode (no html): "url" is never hand-authored or trusted from whatever's already in
// error-page.json - it's recomputed fresh on every push, so it always tracks wherever this
// project's deployed app actually lives today.
export function applyErrorPageMode(
  tenantDir: string,
  record: Record<string, unknown>
): Record<string, unknown> {
  if (typeof record.html === "string") {
    const { url: _url, ...rest } = record;
    return rest;
  }
  const { html: _html, ...rest } = record;
  return { ...rest, url: resolveErrorPageUrl(tenantDir) };
}
