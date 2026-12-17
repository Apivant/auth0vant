import { describe, expect, it } from "vitest";
import { checkAttackProtectionPhoneProviderProtectionDefaultBackoff } from "./attackProtectionPhoneProviderProtectionDefaultBackoff.js";

describe("checkAttackProtectionPhoneProviderProtectionDefaultBackoff", () => {
  it("flags the default backoff strategy", async () => {
    const findings = await checkAttackProtectionPhoneProviderProtectionDefaultBackoff({
      phoneProviderProtection: { type: "default" },
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      code: "attack_protection_phone_provider_protection_default_backoff",
      level: "recommended",
    });
  });

  it("passes when the exponential backoff strategy is set", async () => {
    const findings = await checkAttackProtectionPhoneProviderProtectionDefaultBackoff({
      phoneProviderProtection: { type: "exponential" },
    });

    expect(findings).toEqual([]);
  });

  it("passes when the sub-resource wasn't pulled at all", async () => {
    const findings = await checkAttackProtectionPhoneProviderProtectionDefaultBackoff({});

    expect(findings).toEqual([]);
  });
});
