import { describe, expect, it, vi } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { updateBrandingTheme } from "./brandingThemeEntity.js";

type FakeNamespace = {
  get: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
};

function fakeApi(brandingThemes: FakeNamespace): Auth0ManagementApiClient {
  return { brandingThemes } as unknown as Auth0ManagementApiClient;
}

describe("updateBrandingTheme", () => {
  it("creates a new theme when none exists yet (get() 404s)", async () => {
    const create = vi
      .fn()
      .mockResolvedValue({ themeId: "th_new123", displayName: "My Theme" });
    const api = fakeApi({
      get: vi.fn().mockRejectedValue(new ManagementApiError(404, "p", "Not Found")),
      create,
      update: vi.fn(),
    });

    const result = await updateBrandingTheme(api, { displayName: "My Theme" });

    expect(create).toHaveBeenCalledWith({ displayName: "My Theme" });
    expect(result).toEqual({ themeId: "th_new123", displayName: "My Theme" });
  });

  it("updates the existing theme by its themeId when one already exists", async () => {
    const update = vi
      .fn()
      .mockResolvedValue({ themeId: "th_abc123", displayName: "Updated" });
    const api = fakeApi({
      get: vi.fn().mockResolvedValue({ themeId: "th_abc123", displayName: "Old" }),
      create: vi.fn(),
      update,
    });

    const result = await updateBrandingTheme(api, {
      themeId: "th_abc123",
      displayName: "Updated",
    });

    expect(update).toHaveBeenCalledWith("th_abc123", { displayName: "Updated" });
    expect(result).toEqual({ themeId: "th_abc123", displayName: "Updated" });
  });

  it("re-throws any error from get() other than a 404", async () => {
    const api = fakeApi({
      get: vi.fn().mockRejectedValue(new Error("boom")),
      create: vi.fn(),
      update: vi.fn(),
    });

    await expect(updateBrandingTheme(api, { displayName: "My Theme" })).rejects.toThrow(
      "boom"
    );
  });
});
