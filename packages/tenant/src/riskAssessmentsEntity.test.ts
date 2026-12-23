import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getRiskAssessmentsRecord,
  listRiskAssessmentsRecords,
  updateRiskAssessmentsRecord,
} from "./riskAssessmentsEntity.js";

type FakeNamespace = {
  get?: (...args: unknown[]) => Promise<unknown>;
  update?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(overrides: Record<string, FakeNamespace>) {
  return overrides as unknown as Auth0ManagementApiClient;
}

const ALL_OK: Record<string, FakeNamespace> = {
  riskAssessmentsSettings: { get: async () => ({ enabled: true }) },
  riskAssessmentsSettingsNewDevice: { get: async () => ({ remember_for: 30 }) },
};

describe("getRiskAssessmentsRecord", () => {
  it("dispatches to the matching sub-resource, spread flat with its id", async () => {
    const api = fakeApi({
      riskAssessmentsSettings: { get: async () => ({ enabled: true }) },
    });

    await expect(getRiskAssessmentsRecord(api, "settings")).resolves.toEqual({
      id: "settings",
      enabled: true,
    });
  });

  it("throws on an unknown id", async () => {
    await expect(getRiskAssessmentsRecord(fakeApi({}), "not-a-real-id")).rejects.toThrow(
      /Unknown risk-assessments record id/
    );
  });
});

describe("listRiskAssessmentsRecords", () => {
  it("returns a record for every sub-resource that resolves", async () => {
    const records = await listRiskAssessmentsRecords(fakeApi(ALL_OK));

    expect(records).toHaveLength(2);
    expect(records.map((r) => r.id).sort()).toEqual(["new-device", "settings"].sort());
  });

  it("skips a sub-resource that 404s (not available on this tenant's plan) instead of failing", async () => {
    const api = fakeApi({
      ...ALL_OK,
      riskAssessmentsSettingsNewDevice: {
        get: async () => {
          throw new ManagementApiError(
            404,
            "/risk-assessments/settings/new-device",
            "Not Found"
          );
        },
      },
    });

    const records = await listRiskAssessmentsRecords(api);

    expect(records).toHaveLength(1);
    expect(records.some((r) => r.id === "new-device")).toBe(false);
  });

  it("skips a sub-resource that 403s (feature disabled on this tenant)", async () => {
    const api = fakeApi({
      ...ALL_OK,
      riskAssessmentsSettings: {
        get: async () => {
          throw new ManagementApiError(
            403,
            "/risk-assessments/settings",
            "Insufficient privileges"
          );
        },
      },
    });

    const records = await listRiskAssessmentsRecords(api);

    expect(records).toHaveLength(1);
    expect(records.some((r) => r.id === "settings")).toBe(false);
  });

  it("doesn't swallow an error that isn't a 404/403", async () => {
    const api = fakeApi({
      ...ALL_OK,
      riskAssessmentsSettings: {
        get: async () => {
          throw new ManagementApiError(
            500,
            "/risk-assessments/settings",
            "Internal Server Error"
          );
        },
      },
    });

    await expect(listRiskAssessmentsRecords(api)).rejects.toThrow(/500/);
  });
});

describe("updateRiskAssessmentsRecord", () => {
  it("strips the synthetic id before calling update, then re-tags the response", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      riskAssessmentsSettingsNewDevice: {
        update: async (params) => {
          calls.push(params);
          return { remember_for: 14 };
        },
      },
    });

    const result = await updateRiskAssessmentsRecord(api, "new-device", {
      id: "new-device",
      remember_for: 14,
    });

    expect(calls).toEqual([{ remember_for: 14 }]);
    expect(result).toEqual({ id: "new-device", remember_for: 14 });
  });

  it("throws on an unknown id", async () => {
    await expect(
      updateRiskAssessmentsRecord(fakeApi({}), "not-a-real-id", {})
    ).rejects.toThrow(/Unknown risk-assessments record id/);
  });
});
