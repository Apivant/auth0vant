import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createEmailProviderNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createEmailProviderNamespace", () => {
  it("returns the raw get() response", async () => {
    const provider = createEmailProviderNamespace(
      createFakeClient({ name: "smtp", enabled: true })
    );

    await expect(provider.get()).resolves.toEqual({ name: "smtp", enabled: true });
  });

  it("always requests every field on get(), not just the default name/enabled", async () => {
    const client = createFakeClient({ name: "smtp", enabled: true });
    const provider = createEmailProviderNamespace(client);

    await provider.get();

    expect(client.request).toHaveBeenCalledWith(
      expect.objectContaining({
        query: {
          fields: "name,enabled,default_from_address,credentials,settings",
          include_fields: true,
        },
      })
    );
  });

  it("returns the raw create() response", async () => {
    const provider = createEmailProviderNamespace(
      createFakeClient({ name: "smtp", enabled: true })
    );

    await expect(
      provider.create({ name: "smtp", credentials: { smtp_host: "smtp.example.com" } })
    ).resolves.toEqual({ name: "smtp", enabled: true });
  });

  it("returns the raw update() response", async () => {
    const provider = createEmailProviderNamespace(
      createFakeClient({ name: "smtp", enabled: false })
    );

    await expect(provider.update({ enabled: false })).resolves.toEqual({
      name: "smtp",
      enabled: false,
    });
  });

  it("calls delete() with no body", async () => {
    const provider = createEmailProviderNamespace(createFakeClient(undefined));

    await expect(provider.delete()).resolves.toBeUndefined();
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const provider = createEmailProviderNamespace(
        createFakeClient({ name: "smtp", enabled: true })
      );

      await expect(provider.get()).resolves.toBeDefined();
      await expect(
        provider.create({ name: "smtp", credentials: {} })
      ).resolves.toBeDefined();
      await expect(provider.update({})).resolves.toBeDefined();
      await provider.delete();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const provider = createEmailProviderNamespace({ request: vi.fn() });

      await expect(provider.get([])).rejects.toThrow(
        "Missing required scope: read:email_provider"
      );
      await expect(
        provider.create({ name: "smtp", credentials: {} }, [])
      ).rejects.toThrow("Missing required scope: create:email_provider");
      await expect(provider.update({}, [])).rejects.toThrow(
        "Missing required scope: update:email_provider"
      );
      await expect(provider.delete([])).rejects.toThrow(
        "Missing required scope: delete:email_provider"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const provider = createEmailProviderNamespace(
        createFakeClient({ name: "smtp", enabled: true })
      );

      await expect(provider.get(["read:email_provider"])).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const provider = createEmailProviderNamespace({ request: vi.fn() }, []);

      await expect(provider.update({})).rejects.toThrow(
        "Missing required scope: update:email_provider"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const provider = createEmailProviderNamespace(
        createFakeClient({ name: "smtp" }),
        []
      );

      await expect(provider.update({}, ["update:email_provider"])).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const provider = createEmailProviderNamespace(createFakeClient({ name: "smtp" }), [
        "update:email_provider",
      ]);

      await expect(provider.update({})).resolves.toBeDefined();
    });
  });
});
