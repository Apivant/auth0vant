import { buildFinding } from "../../utils/finding.js";
import type { Finding, ValidationDefinition } from "../../utils/types.js";
import type { AttackProtectionConfig } from "./shared.js";
import { loadCheck } from "./shared.js";

const checkBotDetectionSetting = loadCheck("checkBotDetectionSetting.js");

export const DEFINITIONS: Record<string, ValidationDefinition> = {
  attack_protection_bot_detection_password_policy_disabled: {
    level: "important",
    description: "Bot detection's password login challenge policy is disabled.",
    property: "bot_detection.challenge_password_policy",
  },
};

export async function checkAttackProtectionBotDetectionPasswordPolicyDisabled(
  config: AttackProtectionConfig
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const result = await checkBotDetectionSetting({
    attackProtection: { botDetection: config.botDetection },
  });

  for (const item of result.details) {
    if (item.status !== "red" || item.field !== "policy_disabled") continue;
    findings.push(
      buildFinding(
        DEFINITIONS,
        "attack_protection_bot_detection_password_policy_disabled",
        "Bot Detection",
        "bot_detection.challenge_password_policy: Password login challenge policy is disabled."
      )
    );
  }

  return findings;
}
