import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { ManagementApiError } from "../api-client.js";
import { createBrandingThemesNamespace } from "./index.js";

const rawTheme = {
  themeId: "th_abc123",
  displayName: "My Theme",
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createBrandingThemesNamespace", () => {
  it("get() returns the raw theme", async () => {
    const themes = createBrandingThemesNamespace(createFakeClient(rawTheme));

    await expect(themes.get()).resolves.toEqual(rawTheme);
  });

  it("get() lets a 404 (no theme created yet) through as-is", async () => {
    const request = vi
      .fn()
      .mockRejectedValue(
        new ManagementApiError(404, "/branding/themes/default", "Not Found")
      );
    const themes = createBrandingThemesNamespace({ request });

    await expect(themes.get()).rejects.toMatchObject({ status: 404 });
  });

  it("get() normalizes a 400 (ULP customization not enabled) to a 404", async () => {
    const request = vi
      .fn()
      .mockRejectedValue(
        new ManagementApiError(400, "/branding/themes/default", "Not enabled")
      );
    const themes = createBrandingThemesNamespace({ request });

    await expect(themes.get()).rejects.toMatchObject({ status: 404 });
  });

  it("get() re-throws any other error untouched", async () => {
    const request = vi.fn().mockRejectedValue(new Error("boom"));
    const themes = createBrandingThemesNamespace({ request });

    await expect(themes.get()).rejects.toThrow("boom");
  });

  it("create() returns the raw created theme", async () => {
    const themes = createBrandingThemesNamespace(createFakeClient(rawTheme));

    await expect(themes.create({ displayName: "My Theme" } as never)).resolves.toEqual(
      rawTheme
    );
  });

  it("update() returns the raw updated theme", async () => {
    const themes = createBrandingThemesNamespace(createFakeClient(rawTheme));

    await expect(
      themes.update("th_abc123", { displayName: "My Theme" } as never)
    ).resolves.toEqual(rawTheme);
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const themes = createBrandingThemesNamespace(createFakeClient(rawTheme));

      await expect(themes.get()).resolves.toBeDefined();
      await expect(themes.create({ displayName: "x" } as never)).resolves.toBeDefined();
      await expect(
        themes.update("th_abc123", { displayName: "x" } as never)
      ).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const themes = createBrandingThemesNamespace({ request: vi.fn() });

      await expect(themes.get([])).rejects.toThrow(
        "Missing required scope: read:branding"
      );
      await expect(themes.create({ displayName: "x" } as never, [])).rejects.toThrow(
        "Missing required scope: update:branding"
      );
      await expect(
        themes.update("th_abc123", { displayName: "x" } as never, [])
      ).rejects.toThrow("Missing required scope: update:branding");
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const themes = createBrandingThemesNamespace({ request: vi.fn() }, []);

      await expect(themes.create({ displayName: "x" } as never)).rejects.toThrow(
        "Missing required scope: update:branding"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue(rawTheme);
      const themes = createBrandingThemesNamespace({ request }, []);

      await expect(
        themes.create({ displayName: "x" } as never, ["update:branding"])
      ).resolves.toBeDefined();
    });
  });
});
