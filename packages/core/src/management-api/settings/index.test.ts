import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createSettingsNamespace } from "./index.js";

const rawSettings = {
  friendly_name: "Apivant",
  session_lifetime: 8760,
  idle_session_lifetime: 0.0333,
  sandbox_version: "22",
  sandbox_versions_available: ["18", "20", "22"],
  error_page: { html: "<html>...</html>", show_log_link: true },
  guardian_mfa_page: { html: "<html>...</html>", enabled: true },
  change_password: { html: "<html>...</html>", enabled: false },
};

const strippedSettings = {
  friendly_name: "Apivant",
  session_lifetime_in_minutes: 525600,
  idle_session_lifetime_in_minutes: 2,
  sandbox_version: "22",
  sandbox_versions_available: ["18", "20", "22"],
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createSettingsNamespace", () => {
  it("strips error_page/guardian_mfa_page/change_password and converts lifetime fields to minutes on get()", async () => {
    const settings = createSettingsNamespace(createFakeClient(rawSettings));

    const result = await settings.get();

    expect(result).toEqual(strippedSettings);
  });

  it("strips the same fields from update()'s response too", async () => {
    const settings = createSettingsNamespace(createFakeClient(rawSettings));

    await expect(settings.update({ friendly_name: "Apivant" })).resolves.toEqual(
      strippedSettings
    );
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const settings = createSettingsNamespace(createFakeClient(rawSettings));

      await expect(settings.get()).resolves.toBeDefined();
      await expect(settings.update({ friendly_name: "Apivant" })).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const settings = createSettingsNamespace({ request: vi.fn() });

      await expect(settings.get([])).rejects.toThrow(
        "Missing required scope: read:tenant_settings"
      );
      await expect(settings.update({ friendly_name: "Apivant" }, [])).rejects.toThrow(
        "Missing required scope: update:tenant_settings"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const settings = createSettingsNamespace(createFakeClient(rawSettings));

      await expect(settings.get(["read:tenant_settings"])).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const settings = createSettingsNamespace({ request: vi.fn() }, []);

      await expect(settings.update({ friendly_name: "Apivant" })).rejects.toThrow(
        "Missing required scope: update:tenant_settings"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const settings = createSettingsNamespace(createFakeClient(rawSettings), []);

      await expect(
        settings.update({ friendly_name: "Apivant" }, ["update:tenant_settings"])
      ).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const settings = createSettingsNamespace(createFakeClient(rawSettings), [
        "update:tenant_settings",
      ]);

      await expect(settings.update({ friendly_name: "Apivant" })).resolves.toBeDefined();
    });
  });
});
