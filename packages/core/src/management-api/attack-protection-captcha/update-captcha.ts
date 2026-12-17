import type { Management } from "auth0";
import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateCaptchaParams = Management.UpdateAttackProtectionCaptchaRequestContent;

// https://auth0.com/docs/api/management/v2/attack-protection/patch-captcha
//
// Each provider field (arkose/hcaptcha/friendly_captcha/recaptcha_enterprise/recaptcha_v2) carries
// a write-only secret on this request that the GET response never echoes back (confirmed on the
// SDK's own types - GetAttackProtectionCaptchaResponseContent's provider objects only ever carry
// public fields like siteKey). Merging that secret back into a pulled record before it's written
// to disk is handled one layer up, in packages/tenant-config/src/attackProtectionEntity.ts (same
// reasoning as email-provider's own write-only `credentials` - see its README) - this builder
// stays a plain passthrough, no stripping needed.
export function buildUpdateCaptchaRequest(
  params: UpdateCaptchaParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:attack_protection"], scopes);
  return {
    method: "PATCH",
    path: "/attack-protection/captcha",
    body: params as unknown as Record<string, unknown>,
  };
}
