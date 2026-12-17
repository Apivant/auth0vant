import type { Auth0Client } from "auth0vant/packages/app/src/types.js";
import { applyAppUrlsToClient } from "../../clientUrls.js";
import { recordsAreEqual } from "../../sortKeysDeep.js";

export interface AppUrlsFixResult {
  updated: Auth0Client;
  changed: boolean;
}

// Applies this app's callback/logout/origin URLs for baseUrl, and for deployedUrl too when set -
// same two calls entityRegistry.ts's clients.afterCreate makes for a brand-new client, just
// against a client that already exists locally instead of one just created by `import`.
export function applyAppUrlsFix(
  client: Auth0Client,
  baseUrl: string,
  deployedUrl?: string
): AppUrlsFixResult {
  let updated = applyAppUrlsToClient(client, baseUrl);
  if (deployedUrl) {
    updated = applyAppUrlsToClient(updated, deployedUrl);
  }

  return {
    updated,
    changed: !recordsAreEqual(
      client as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>
    ),
  };
}
