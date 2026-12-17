import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { getErrorPage } from "./get-error-page.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("getErrorPage", () => {
  it("extracts error_page from the raw /tenants/settings response", async () => {
    const client = createFakeClient({
      friendly_name: "Apivant",
      error_page: { html: "<html>...</html>", show_log_link: true },
    });

    await expect(getErrorPage(client)).resolves.toEqual({
      html: "<html>...</html>",
      show_log_link: true,
    });
  });

  it("defaults to {} when error_page is absent, unlike settings.get() which strips it", async () => {
    const client = createFakeClient({ friendly_name: "Apivant" });

    await expect(getErrorPage(client)).resolves.toEqual({});
  });

  it("requires read:tenant_settings", async () => {
    const client = createFakeClient({});

    await expect(getErrorPage(client, [])).rejects.toThrow(
      "Missing required scope: read:tenant_settings"
    );
    await expect(getErrorPage(client, ["read:tenant_settings"])).resolves.toEqual({});
  });

  it("skips the scope check when scopes is omitted", async () => {
    const client = createFakeClient({ error_page: { url: "https://example.com/error" } });

    await expect(getErrorPage(client)).resolves.toEqual({
      url: "https://example.com/error",
    });
  });
});
