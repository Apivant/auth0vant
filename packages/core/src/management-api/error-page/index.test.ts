import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createErrorPageNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createErrorPageNamespace", () => {
  it("get() returns the raw error_page object", async () => {
    const errorPage = createErrorPageNamespace(
      createFakeClient({ error_page: { html: "<html>...</html>" } })
    );

    await expect(errorPage.get()).resolves.toEqual({ html: "<html>...</html>" });
  });

  it("update() sends error_page and returns it back from the response", async () => {
    const request = vi
      .fn()
      .mockResolvedValue({ error_page: { url: "https://example.com/error" } });
    const errorPage = createErrorPageNamespace({ request });

    await expect(errorPage.update({ url: "https://example.com/error" })).resolves.toEqual(
      { url: "https://example.com/error" }
    );
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { error_page: { url: "https://example.com/error" } },
      })
    );
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const errorPage = createErrorPageNamespace(
        createFakeClient({ error_page: { show_log_link: true } })
      );

      await expect(errorPage.get()).resolves.toBeDefined();
      await expect(errorPage.update({ show_log_link: true })).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const errorPage = createErrorPageNamespace({ request: vi.fn() });

      await expect(errorPage.get([])).rejects.toThrow(
        "Missing required scope: read:tenant_settings"
      );
      await expect(errorPage.update({}, [])).rejects.toThrow(
        "Missing required scope: update:tenant_settings"
      );
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const errorPage = createErrorPageNamespace({ request: vi.fn() }, []);

      await expect(errorPage.update({})).rejects.toThrow(
        "Missing required scope: update:tenant_settings"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const errorPage = createErrorPageNamespace(createFakeClient({}), []);

      await expect(errorPage.update({}, ["update:tenant_settings"])).resolves.toEqual({});
    });
  });
});
