import type { Auth0Client } from "auth0vant/packages/app/src/types.js";

export interface AppUrls {
  callbackUrl: string;
  logoutUrl: string;
  origin: string;
}

export function buildAppUrls(baseUrl: string, clientId: string): AppUrls {
  return {
    callbackUrl: `${baseUrl}/callback/${clientId}`,
    logoutUrl: `${baseUrl}`,
    origin: baseUrl,
  };
}

// APP_URL (an env var, not part of the project's .auth0vant.json) is a rare full override for
// when the local app is reached through something other than plain localhost (e.g. a tunnel) -
// everything else here comes from the project's own config, via loadProjectConfig.
export function resolveBaseUrl(env: NodeJS.ProcessEnv, localAppPort: number): string {
  if (env.APP_URL) {
    return env.APP_URL.replace(/\/$/, "");
  }

  return `http://localhost:${localAppPort}`;
}

// Which of this app's callback/logout/origin URLs for `baseUrl` a client is missing, based on its
// app_type - non_interactive clients never log in, so none of these apply; regular_web clients
// don't use web_origins (browser-based cross-origin authentication doesn't apply to a
// server-side redirect flow). A third-party client (is_first_party: false) never gets a logout
// URL - Auth0 rejects any non-empty allowed_logout_urls for one, regardless of app_type. Read-only
// - the running app warns on what it finds here rather than patching the client itself; see
// applyAppUrlsToClient for the import-time equivalent that does write these in.
export function missingAppUrls(client: Auth0Client, baseUrl: string): string[] {
  if (client.app_type === "non_interactive") {
    return [];
  }
  if (!client.client_id) {
    return [];
  }

  const appUrls = buildAppUrls(baseUrl, client.client_id);
  const missing: string[] = [];

  if (!(client.callbacks || []).includes(appUrls.callbackUrl)) {
    missing.push(`callback ${appUrls.callbackUrl}`);
  }
  if (
    client.is_first_party !== false &&
    !(client.allowed_logout_urls || []).includes(appUrls.logoutUrl)
  ) {
    missing.push(`logout URL ${appUrls.logoutUrl}`);
  }
  if (
    client.app_type !== "regular_web" &&
    !(client.web_origins || []).includes(appUrls.origin)
  ) {
    missing.push(`web origin ${appUrls.origin}`);
  }

  return missing;
}

// Adds this app's callback/logout/origin URLs for `baseUrl` onto a single client, based on its
// app_type - same rules as missingAppUrls. Used when importing a brand-new client, before its
// first deploy; the running app itself never patches a client file on its own, it only checks via
// missingAppUrls.
export function applyAppUrlsToClient(client: Auth0Client, baseUrl: string): Auth0Client {
  if (client.app_type === "non_interactive") {
    return client;
  }
  if (!client.client_id) {
    return client;
  }
  return ensureUrls(client, buildAppUrls(baseUrl, client.client_id));
}

function ensureUrls(client: Auth0Client, appUrls: AppUrls): Auth0Client {
  return {
    ...client,
    callbacks: addIfMissing(client.callbacks || [], appUrls.callbackUrl),
    ...(client.is_first_party !== false && {
      allowed_logout_urls: addIfMissing(
        client.allowed_logout_urls || [],
        appUrls.logoutUrl
      ),
    }),
    ...(client.app_type !== "regular_web" && {
      web_origins: addIfMissing(client.web_origins || [], appUrls.origin),
    }),
  };
}

function addIfMissing(list: string[], value: string): string[] {
  if (list.includes(value)) {
    return list;
  }
  return [...list, value];
}
