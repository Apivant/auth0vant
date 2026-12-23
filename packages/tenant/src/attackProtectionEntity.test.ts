import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getAttackProtectionRecord,
  listAttackProtectionRecords,
  updateAttackProtectionRecord,
} from "./attackProtectionEntity.js";

type FakeNamespace = {
  get?: (...args: unknown[]) => Promise<unknown>;
  update?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(overrides: Record<string, FakeNamespace>) {
  return overrides as unknown as Auth0ManagementApiClient;
}

const ALL_OK: Record<string, FakeNamespace> = {
  attackProtectionBotDetection: { get: async () => ({ bot_detection_level: "high" }) },
  attackProtectionBreachedPasswordDetection: { get: async () => ({ enabled: true }) },
  attackProtectionBruteForceProtection: { get: async () => ({ enabled: true }) },
  attackProtectionCaptcha: { get: async () => ({ active_provider_id: "recaptcha_v2" }) },
  attackProtectionPhoneProviderProtection: { get: async () => ({ type: "exponential" }) },
  attackProtectionSuspiciousIpThrottling: { get: async () => ({ enabled: true }) },
};

describe("getAttackProtectionRecord", () => {
  it("dispatches to the matching sub-resource, spread flat with its id", async () => {
    const api = fakeApi({
      attackProtectionBotDetection: {
        get: async () => ({ bot_detection_level: "high" }),
      },
    });

    await expect(getAttackProtectionRecord(api, "bot-detection")).resolves.toEqual({
      id: "bot-detection",
      bot_detection_level: "high",
    });
  });

  it("throws on an unknown id", async () => {
    await expect(getAttackProtectionRecord(fakeApi({}), "not-a-real-id")).rejects.toThrow(
      /Unknown attack-protection record id/
    );
  });
});

describe("listAttackProtectionRecords", () => {
  it("returns a record for every sub-resource that resolves", async () => {
    const records = await listAttackProtectionRecords(fakeApi(ALL_OK));

    expect(records).toHaveLength(6);
    expect(records.map((r) => r.id).sort()).toEqual(
      [
        "bot-detection",
        "breached-password-detection",
        "brute-force-protection",
        "captcha",
        "phone-provider-protection",
        "suspicious-ip-throttling",
      ].sort()
    );
  });

  it("skips a sub-resource that 404s (not available on this tenant's plan) instead of failing", async () => {
    const api = fakeApi({
      ...ALL_OK,
      attackProtectionPhoneProviderProtection: {
        get: async () => {
          throw new ManagementApiError(
            404,
            "/attack-protection/phone-provider-protection",
            "Not Found"
          );
        },
      },
    });

    const records = await listAttackProtectionRecords(api);

    expect(records).toHaveLength(5);
    expect(records.some((r) => r.id === "phone-provider-protection")).toBe(false);
  });

  it("skips a sub-resource that 403s (feature disabled on this tenant)", async () => {
    const api = fakeApi({
      ...ALL_OK,
      attackProtectionCaptcha: {
        get: async () => {
          throw new ManagementApiError(
            403,
            "/attack-protection/captcha",
            "Insufficient privileges"
          );
        },
      },
    });

    const records = await listAttackProtectionRecords(api);

    expect(records).toHaveLength(5);
    expect(records.some((r) => r.id === "captcha")).toBe(false);
  });

  it("doesn't swallow an error that isn't a 404/403", async () => {
    const api = fakeApi({
      ...ALL_OK,
      attackProtectionBruteForceProtection: {
        get: async () => {
          throw new ManagementApiError(
            500,
            "/attack-protection/brute-force-protection",
            "Internal Server Error"
          );
        },
      },
    });

    await expect(listAttackProtectionRecords(api)).rejects.toThrow(/500/);
  });
});

describe("updateAttackProtectionRecord", () => {
  it("strips the synthetic id before calling update, then re-tags the response", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      attackProtectionBruteForceProtection: {
        update: async (params) => {
          calls.push(params);
          return { enabled: false };
        },
      },
    });

    const result = await updateAttackProtectionRecord(api, "brute-force-protection", {
      id: "brute-force-protection",
      enabled: false,
    });

    expect(calls).toEqual([{ enabled: false }]);
    expect(result).toEqual({ id: "brute-force-protection", enabled: false });
  });

  it("throws on an unknown id", async () => {
    await expect(
      updateAttackProtectionRecord(fakeApi({}), "not-a-real-id", {})
    ).rejects.toThrow(/Unknown attack-protection record id/);
  });

  describe("captcha secrets", () => {
    it("merges a provider secret just sent back into the response, which never echoes it", async () => {
      const api = fakeApi({
        attackProtectionCaptcha: {
          update: async () => ({
            active_provider_id: "hcaptcha",
            hcaptcha: { siteKey: "site-123" },
          }),
        },
      });

      const result = await updateAttackProtectionRecord(api, "captcha", {
        id: "captcha",
        active_provider_id: "hcaptcha",
        hcaptcha: { siteKey: "site-123", secret: "shh" },
      });

      expect(result).toEqual({
        id: "captcha",
        active_provider_id: "hcaptcha",
        hcaptcha: { siteKey: "site-123", secret: "shh" },
      });
    });

    it("leaves a provider untouched in the response when it wasn't part of the push", async () => {
      const api = fakeApi({
        attackProtectionCaptcha: {
          update: async () => ({
            active_provider_id: "hcaptcha",
            hcaptcha: { siteKey: "site-123" },
            recaptcha_v2: { siteKey: "other-site" },
          }),
        },
      });

      const result = await updateAttackProtectionRecord(api, "captcha", {
        id: "captcha",
        active_provider_id: "hcaptcha",
        hcaptcha: { siteKey: "site-123", secret: "shh" },
      });

      expect(result).toEqual({
        id: "captcha",
        active_provider_id: "hcaptcha",
        hcaptcha: { siteKey: "site-123", secret: "shh" },
        recaptcha_v2: { siteKey: "other-site" },
      });
    });
  });
});
