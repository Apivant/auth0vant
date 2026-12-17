import { buildFinding } from "../../utils/finding.js";
import type { Finding, ValidationDefinition } from "../../utils/types.js";
import type { AttackProtectionConfig } from "./shared.js";
import { loadCheck } from "./shared.js";

const checkBotDetectionSetting = loadCheck("checkBotDetectionSetting.js");

export const DEFINITIONS: Record<string, ValidationDefinition> = {
  attack_protection_bot_detection_allowlist_present: {
    level: "recommended",
    description: "Bot detection's allowlist is configured with entries.",
    property: "bot_detection.allowlist",
  },
};

export async function checkAttackProtectionBotDetectionAllowlistPresent(
  config: AttackProtectionConfig
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const result = await checkBotDetectionSetting({
    attackProtection: { botDetection: config.botDetection },
  });

  for (const item of result.details) {
    if (item.status !== "red" || item.field !== "allowlistPresent") continue;
    findings.push(
      buildFinding(
        DEFINITIONS,
        "attack_protection_bot_detection_allowlist_present",
        "Bot Detection",
        `bot_detection.allowlist: Allowlist is configured with entries: ${item.value}.`
      )
    );
  }

  return findings;
}
