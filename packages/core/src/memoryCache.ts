import type { TokenCache } from "./clientCredentials.js";

export function createMemoryCache(): TokenCache {
  let stored: { access_token: string; expires_at: number; scope?: string } | null = null;

  return {
    read() {
      if (!stored || Date.now() >= stored.expires_at) return null;
      return stored.access_token;
    },
    write(accessToken, expiresAt, scope) {
      stored = { access_token: accessToken, expires_at: expiresAt, scope };
    },
    clear() {
      stored = null;
    },
  };
}
