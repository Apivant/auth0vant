import { buildFinding } from "../../utils/finding.js";
import type { Finding, ValidationDefinition } from "../../utils/types.js";
import type { AttackProtectionConfig } from "./shared.js";
import { loadCheck } from "./shared.js";

const checkBotDetectionSetting = loadCheck("checkBotDetectionSetting.js");

export const DEFINITIONS: Record<string, ValidationDefinition> = {
  attack_protection_bot_detection_passwordless_policy_disabled: {
    level: "important",
    description: "Bot detection's passwordless challenge policy is disabled.",
    property: "bot_detection.challenge_passwordless_policy",
  },
};

export async function checkAttackProtectionBotDetectionPasswordlessPolicyDisabled(
  config: AttackProtectionConfig
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const result = await checkBotDetectionSetting({
    attackProtection: { botDetection: config.botDetection },
  });

  for (const item of result.details) {
    if (item.status !== "red" || item.field !== "passwordless_policy_disabled") continue;
    findings.push(
      buildFinding(
        DEFINITIONS,
        "attack_protection_bot_detection_passwordless_policy_disabled",
        "Bot Detection",
        "bot_detection.challenge_passwordless_policy: Passwordless challenge policy is disabled."
      )
    );
  }

  return findings;
}
