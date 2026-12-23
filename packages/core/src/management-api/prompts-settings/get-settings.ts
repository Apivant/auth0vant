import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type PromptsSettings = Management.GetSettingsResponseContent;

// https://auth0.com/docs/api/management/v2/prompts/get-prompts
//
// The Universal Login-wide settings (identifier-first, WebAuthn-as-first-factor, the
// classic/new Universal Login experience toggle) - a tenant-wide singleton, distinct from both
// "settings" (plain tenant settings) and "prompts-partials"/"prompts-text" (which cover two other,
// unrelated operation groups under the same /prompts path - see tools/openapi/reference/
// prompts.md). Despite the generic-sounding name, `GetSettingsResponseContent` is this resource's
// own real SDK type, confirmed by its exact field set (universal_login_experience/
// identifier_first/webauthn_platform_first_factor) - not reused from tenant settings', which is a
// much larger, differently-shaped type.
export function buildGetPromptsSettingsRequest(scopes?: string[]): RequestDescriptor {
  requireScopes(["read:prompts"], scopes);
  return { method: "GET", path: "/prompts" };
}
