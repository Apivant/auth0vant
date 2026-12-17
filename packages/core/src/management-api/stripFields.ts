// Generic field-removal mechanic, reusable by any entity on either a write path (Auth0 often
// rejects or ignores a write body that echoes back server-set/read-only fields from a GET
// response) or a read path (keeping a live secret out of what gets written to local config). Logs
// each field it removes - only visible with AUTH0_LOG=debug (see ../logger.ts), since this fires
// on every single call and would just be noise otherwise.

import { debugLog } from "../logger.js";

export function stripFields(
  body: Record<string, unknown>,
  fields: readonly string[],
  context: string,
  reason = "not accepted on this call"
): Record<string, unknown> {
  const result = { ...body };
  for (const field of fields) {
    if (field in result) {
      debugLog(`[${context}] stripping "${field}" - ${reason}`);
      delete result[field];
    }
  }
  return result;
}

// A secrets[] entry read back from the API never carries `value` (write-only, never echoed) -
// only `{ name, updated_at }`. Shared by every entity whose write body can carry a secrets array
// (actions, actions-modules): reusing a pulled/local record as that write body would otherwise
// send `updated_at` straight back to an API call that only accepts `{ name, value }` on write, so
// it's stripped from each entry here regardless of what else is in the body.
export function stripSecretsUpdatedAt(secrets: unknown, context: string): unknown {
  if (!Array.isArray(secrets)) return secrets;
  return secrets.map((secret) => {
    if (!secret || typeof secret !== "object" || !("updated_at" in secret)) return secret;
    debugLog(`[${context}] stripping "secrets[].updated_at" - not accepted on this call`);
    const rest = { ...(secret as Record<string, unknown>) };
    delete rest.updated_at;
    return rest;
  });
}
