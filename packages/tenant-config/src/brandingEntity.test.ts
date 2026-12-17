import { describe, expect, it, vi } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getBrandingRecord,
  listBrandingRecords,
  updateBrandingRecord,
} from "./brandingEntity.js";

type FakeNamespace = {
  get?: (...args: unknown[]) => Promise<unknown>;
  create?: (...args: unknown[]) => Promise<unknown>;
  update?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(overrides: {
  branding?: FakeNamespace;
  brandingThemes?: FakeNamespace;
}): Auth0ManagementApiClient {
  return overrides as unknown as Auth0ManagementApiClient;
}

describe("getBrandingRecord", () => {
  it("dispatches 'settings' spread flat with its id", async () => {
    const api = fakeApi({
      branding: { get: async () => ({ logo_url: "https://example.com/logo.png" }) },
    });

    await expect(getBrandingRecord(api, "settings")).resolves.toEqual({
      id: "settings",
      logo_url: "https://example.com/logo.png",
    });
  });

  it("dispatches 'theme' spread flat with its id", async () => {
    const api = fakeApi({
      brandingThemes: { get: async () => ({ themeId: "th_abc123" }) },
    });

    await expect(getBrandingRecord(api, "theme")).resolves.toEqual({
      id: "theme",
      themeId: "th_abc123",
    });
  });

  it("throws on an unknown id", async () => {
    await expect(getBrandingRecord(fakeApi({}), "not-a-real-id")).rejects.toThrow(
      /Unknown branding record/
    );
  });
});

describe("listBrandingRecords", () => {
  it("returns both records when both are configured", async () => {
    const api = fakeApi({
      branding: { get: async () => ({ logo_url: "x" }) },
      brandingThemes: { get: async () => ({ themeId: "th_abc123" }) },
    });

    await expect(listBrandingRecords(api)).resolves.toEqual([
      { id: "settings", logo_url: "x" },
      { id: "theme", themeId: "th_abc123" },
    ]);
  });

  it("skips the theme when it 404s (nothing configured yet)", async () => {
    const api = fakeApi({
      branding: { get: async () => ({ logo_url: "x" }) },
      brandingThemes: {
        get: async () => {
          throw new ManagementApiError(404, "p", "Not Found");
        },
      },
    });

    await expect(listBrandingRecords(api)).resolves.toEqual([
      { id: "settings", logo_url: "x" },
    ]);
  });

  it("re-throws any error that isn't a 404", async () => {
    const api = fakeApi({
      branding: { get: async () => ({ logo_url: "x" }) },
      brandingThemes: {
        get: async () => {
          throw new Error("boom");
        },
      },
    });

    await expect(listBrandingRecords(api)).rejects.toThrow("boom");
  });
});

describe("updateBrandingRecord", () => {
  it("'settings' strips the id and calls api.branding.update", async () => {
    const update = vi.fn().mockResolvedValue({ logo_url: "updated" });
    const api = fakeApi({ branding: { update } });

    await expect(
      updateBrandingRecord(api, "settings", { id: "settings", logo_url: "x" })
    ).resolves.toEqual({ id: "settings", logo_url: "updated" });
    expect(update).toHaveBeenCalledWith({ logo_url: "x" });
  });

  it("'theme' defers to updateBrandingTheme's own get-or-create branching", async () => {
    const create = vi.fn().mockResolvedValue({ themeId: "th_new123", displayName: "x" });
    const api = fakeApi({
      brandingThemes: {
        get: async () => {
          throw new ManagementApiError(404, "p", "Not Found");
        },
        create,
        update: vi.fn(),
      },
    });

    await expect(
      updateBrandingRecord(api, "theme", { id: "theme", displayName: "x" })
    ).resolves.toEqual({ id: "theme", themeId: "th_new123", displayName: "x" });
    expect(create).toHaveBeenCalledWith({ displayName: "x" });
  });

  it("throws on an unknown id", async () => {
    await expect(updateBrandingRecord(fakeApi({}), "not-a-real-id", {})).rejects.toThrow(
      /Unknown branding record/
    );
  });
});
