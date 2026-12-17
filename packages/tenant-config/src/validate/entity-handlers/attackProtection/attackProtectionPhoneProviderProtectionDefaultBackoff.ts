import { buildFinding } from "../../utils/finding.js";
import type { Finding, ValidationDefinition } from "../../utils/types.js";
import type { AttackProtectionConfig } from "./shared.js";

// No @auth0/auth0-checkmate analyzer covers this sub-resource - unlike every other check in this
// directory, there's nothing to route through loadCheck. Hand-written directly against the one
// field this sub-resource has (confirmed with the user 2026-12-17): Auth0 recommends the
// "exponential" backoff strategy over "default" to better mitigate SMS/voice toll fraud from
// repeated phone-based MFA/passwordless sends.
export const DEFINITIONS: Record<string, ValidationDefinition> = {
  attack_protection_phone_provider_protection_default_backoff: {
    level: "recommended",
    description:
      'Phone provider protection uses the "default" backoff strategy instead of "exponential".',
    property: "phone_provider_protection.type",
  },
};

export async function checkAttackProtectionPhoneProviderProtectionDefaultBackoff(
  config: AttackProtectionConfig
): Promise<Finding[]> {
  const type = config.phoneProviderProtection?.type;
  if (!type || type === "exponential") return [];

  return [
    buildFinding(
      DEFINITIONS,
      "attack_protection_phone_provider_protection_default_backoff",
      "Phone Provider Protection",
      `phone_provider_protection.type: Using the "${type}" backoff strategy - "exponential" is ` +
        "recommended to better mitigate SMS/voice toll fraud."
    ),
  ];
}
