import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { getMfaRecord, listMfaRecords, updateMfaRecord } from "./mfaEntity.js";

type FakeNamespace = {
  get?: (...args: unknown[]) => Promise<unknown>;
  update?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(overrides: Record<string, FakeNamespace>) {
  return overrides as unknown as Auth0ManagementApiClient;
}

const ALL_OK: Record<string, FakeNamespace> = {
  mfaSettings: { get: async () => ({ a: 1 }) },
  mfaPolicies: { get: async () => [] },
  mfaFactors: { get: async () => [] },
  mfaEmailSettings: { get: async () => ({}) },
  mfaPhoneSettings: { get: async () => ({}) },
  mfaPhoneMessageTypes: { get: async () => ({}) },
  mfaPushSelectedProvider: { get: async () => ({}) },
  mfaPushApnsProvider: { get: async () => ({}) },
  mfaPushSnsProvider: { get: async () => ({}) },
  mfaDuoSettings: { get: async () => ({}) },
};

describe("getMfaRecord", () => {
  it("dispatches an object response, spread flat with its id", async () => {
    const api = fakeApi({
      mfaSettings: { get: async () => ({ mfa_session_inactivity_timeout: 604800 }) },
    });

    await expect(getMfaRecord(api, "settings")).resolves.toEqual({
      id: "settings",
      mfa_session_inactivity_timeout: 604800,
    });
  });

  it("wraps a bare-array response under its own key", async () => {
    const api = fakeApi({
      mfaPolicies: { get: async () => ["all-applications"] },
    });

    await expect(getMfaRecord(api, "policies")).resolves.toEqual({
      id: "policies",
      policies: ["all-applications"],
    });
  });

  it("wraps the factors array the same way", async () => {
    const api = fakeApi({
      mfaFactors: { get: async () => [{ name: "sms", enabled: true }] },
    });

    await expect(getMfaRecord(api, "factors")).resolves.toEqual({
      id: "factors",
      factors: [{ name: "sms", enabled: true }],
    });
  });

  it("throws on an unknown id", async () => {
    await expect(getMfaRecord(fakeApi({}), "not-a-real-id")).rejects.toThrow(
      /Unknown mfa record id/
    );
  });

  it("no longer dispatches the deprecated phone/sms provider ids", async () => {
    await expect(getMfaRecord(fakeApi({}), "phone-selected-provider")).rejects.toThrow(
      /Unknown mfa record id/
    );
    await expect(getMfaRecord(fakeApi({}), "sms-twilio-provider")).rejects.toThrow(
      /Unknown mfa record id/
    );
  });
});

describe("listMfaRecords", () => {
  it("returns a record for every sub-resource that resolves", async () => {
    const records = await listMfaRecords(fakeApi(ALL_OK));

    expect(records).toHaveLength(10);
    expect(records.map((r) => r.id).sort()).toEqual(
      [
        "settings",
        "policies",
        "factors",
        "email-settings",
        "phone-settings",
        "phone-message-types",
        "push-selected-provider",
        "push-apns-provider",
        "push-sns-provider",
        "duo-settings",
      ].sort()
    );
  });

  it("skips a sub-resource that 404s (not configured on this tenant) instead of failing", async () => {
    const api = fakeApi({
      ...ALL_OK,
      mfaDuoSettings: {
        get: async () => {
          throw new ManagementApiError(
            404,
            "/guardian/factors/duo/settings",
            "Not Found"
          );
        },
      },
    });

    const records = await listMfaRecords(api);

    expect(records).toHaveLength(9);
    expect(records.some((r) => r.id === "duo-settings")).toBe(false);
  });

  it("skips a sub-resource that 403s (feature disabled on this tenant)", async () => {
    const api = fakeApi({
      ...ALL_OK,
      mfaPhoneSettings: {
        get: async () => {
          throw new ManagementApiError(
            403,
            "/guardian/factors/phone/settings",
            "Insufficient privileges"
          );
        },
      },
    });

    const records = await listMfaRecords(api);

    expect(records).toHaveLength(9);
    expect(records.some((r) => r.id === "phone-settings")).toBe(false);
  });

  it("doesn't swallow an error that isn't a 404/403", async () => {
    const api = fakeApi({
      ...ALL_OK,
      mfaDuoSettings: {
        get: async () => {
          throw new ManagementApiError(
            500,
            "/guardian/factors/duo/settings",
            "Internal Server Error"
          );
        },
      },
    });

    await expect(listMfaRecords(api)).rejects.toThrow(/500/);
  });
});

describe("updateMfaRecord", () => {
  it("strips the synthetic id before calling an object-shaped update, then re-tags the response", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      mfaSettings: {
        update: async (params) => {
          calls.push(params);
          return { mfa_session_inactivity_timeout: 3600 };
        },
      },
    });

    const result = await updateMfaRecord(api, "settings", {
      id: "settings",
      mfa_session_inactivity_timeout: 3600,
    });

    expect(calls).toEqual([{ mfa_session_inactivity_timeout: 3600 }]);
    expect(result).toEqual({ id: "settings", mfa_session_inactivity_timeout: 3600 });
  });

  it("unwraps the policies array before calling update, then re-wraps the response", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      mfaPolicies: {
        update: async (policies) => {
          calls.push(policies);
          return ["all-applications"];
        },
      },
    });

    const result = await updateMfaRecord(api, "policies", {
      id: "policies",
      policies: ["all-applications"],
    });

    expect(calls).toEqual([["all-applications"]]);
    expect(result).toEqual({ id: "policies", policies: ["all-applications"] });
  });

  it("calls update once per factor, then re-fetches the canonical array", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      mfaFactors: {
        update: async (name, params) => {
          calls.push({ name, params });
          return { enabled: (params as { enabled: boolean }).enabled };
        },
        get: async () => [
          { name: "sms", enabled: true },
          { name: "otp", enabled: false },
        ],
      },
    });

    const result = await updateMfaRecord(api, "factors", {
      id: "factors",
      factors: [
        { name: "sms", enabled: true, trial_expired: false },
        { name: "otp", enabled: false, trial_expired: false },
      ],
    });

    expect(calls).toEqual([
      { name: "sms", params: { enabled: true } },
      { name: "otp", params: { enabled: false } },
    ]);
    expect(result).toEqual({
      id: "factors",
      factors: [
        { name: "sms", enabled: true },
        { name: "otp", enabled: false },
      ],
    });
  });

  it("throws on an unknown id", async () => {
    await expect(updateMfaRecord(fakeApi({}), "not-a-real-id", {})).rejects.toThrow(
      /Unknown mfa record id/
    );
  });
});
