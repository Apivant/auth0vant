import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { updateErrorPage } from "./update-error-page.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("updateErrorPage", () => {
  it("sends only error_page in the PATCH /tenants/settings body", async () => {
    const request = vi
      .fn()
      .mockResolvedValue({ error_page: { url: "https://example.com" } });
    const client: ManagementApiClient = { request };

    await updateErrorPage(client, { url: "https://example.com" });

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "PATCH",
        path: "/tenants/settings",
        body: { error_page: { url: "https://example.com" } },
      })
    );
  });

  it("extracts error_page from the response, which PATCH returns in full (200, not 204)", async () => {
    const client = createFakeClient({
      friendly_name: "Apivant",
      error_page: { html: "<html>...</html>", show_log_link: false },
    });

    await expect(updateErrorPage(client, { html: "<html>...</html>" })).resolves.toEqual({
      html: "<html>...</html>",
      show_log_link: false,
    });
  });

  it("defaults to {} when the response has no error_page", async () => {
    const client = createFakeClient({ friendly_name: "Apivant" });

    await expect(updateErrorPage(client, {})).resolves.toEqual({});
  });

  it("requires update:tenant_settings", async () => {
    const client = createFakeClient({});

    await expect(updateErrorPage(client, {}, [])).rejects.toThrow(
      "Missing required scope: update:tenant_settings"
    );
    await expect(
      updateErrorPage(client, {}, ["update:tenant_settings"])
    ).resolves.toEqual({});
  });
});
