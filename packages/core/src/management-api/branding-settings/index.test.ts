import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createBrandingNamespace } from "./index.js";

const rawBranding = {
  colors: { primary: "#FF0000" },
  logo_url: "https://example.com/logo.png",
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createBrandingNamespace", () => {
  it("get() returns the raw branding settings", async () => {
    const branding = createBrandingNamespace(createFakeClient(rawBranding));

    await expect(branding.get()).resolves.toEqual(rawBranding);
  });

  it("update() returns the raw updated branding settings", async () => {
    const branding = createBrandingNamespace(createFakeClient(rawBranding));

    await expect(
      branding.update({ logo_url: "https://example.com/logo.png" })
    ).resolves.toEqual(rawBranding);
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const branding = createBrandingNamespace(createFakeClient(rawBranding));

      await expect(branding.get()).resolves.toBeDefined();
      await expect(branding.update({ logo_url: "x" })).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const branding = createBrandingNamespace({ request: vi.fn() });

      await expect(branding.get([])).rejects.toThrow(
        "Missing required scope: read:branding"
      );
      await expect(branding.update({ logo_url: "x" }, [])).rejects.toThrow(
        "Missing required scope: update:branding"
      );
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const branding = createBrandingNamespace({ request: vi.fn() }, []);

      await expect(branding.update({ logo_url: "x" })).rejects.toThrow(
        "Missing required scope: update:branding"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue(rawBranding);
      const branding = createBrandingNamespace({ request }, []);

      await expect(
        branding.update({ logo_url: "x" }, ["update:branding"])
      ).resolves.toBeDefined();
    });
  });
});
