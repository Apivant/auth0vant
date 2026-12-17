import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createPhoneProviderNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createPhoneProviderNamespace", () => {
  it("returns the raw get() response", async () => {
    const provider = createPhoneProviderNamespace(
      createFakeClient({ id: "pp_123", name: "twilio" })
    );

    await expect(provider.get("pp_123")).resolves.toEqual({
      id: "pp_123",
      name: "twilio",
    });
  });

  it("flattens list()'s providers envelope", async () => {
    const provider = createPhoneProviderNamespace(
      createFakeClient({ providers: [{ id: "pp_123", name: "twilio" }] })
    );

    await expect(provider.list()).resolves.toEqual([{ id: "pp_123", name: "twilio" }]);
  });

  it("returns [] when list() answers with no providers key at all", async () => {
    const provider = createPhoneProviderNamespace(createFakeClient({}));

    await expect(provider.list()).resolves.toEqual([]);
  });

  it("returns the raw create() response", async () => {
    const provider = createPhoneProviderNamespace(
      createFakeClient({ id: "pp_123", name: "twilio" })
    );

    await expect(
      provider.create({ name: "twilio", credentials: { auth_token: "token" } })
    ).resolves.toEqual({ id: "pp_123", name: "twilio" });
  });

  it("returns the raw update() response", async () => {
    const provider = createPhoneProviderNamespace(
      createFakeClient({ id: "pp_123", disabled: true })
    );

    await expect(provider.update("pp_123", { disabled: true })).resolves.toEqual({
      id: "pp_123",
      disabled: true,
    });
  });

  it("calls delete() with no body", async () => {
    const provider = createPhoneProviderNamespace(createFakeClient(undefined));

    await expect(provider.delete("pp_123")).resolves.toBeUndefined();
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const provider = createPhoneProviderNamespace(
        createFakeClient({ id: "pp_123", name: "twilio" })
      );

      await expect(provider.get("pp_123")).resolves.toBeDefined();
      await expect(provider.list()).resolves.toBeDefined();
      await expect(
        provider.create({ name: "twilio", credentials: {} })
      ).resolves.toBeDefined();
      await expect(provider.update("pp_123", {})).resolves.toBeDefined();
      await provider.delete("pp_123");
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const provider = createPhoneProviderNamespace({ request: vi.fn() });

      await expect(provider.get("pp_123", [])).rejects.toThrow(
        "Missing required scope: read:phone_providers"
      );
      await expect(provider.list({}, [])).rejects.toThrow(
        "Missing required scope: read:phone_providers"
      );
      await expect(
        provider.create({ name: "twilio", credentials: {} }, [])
      ).rejects.toThrow("Missing required scope: create:phone_providers");
      await expect(provider.update("pp_123", {}, [])).rejects.toThrow(
        "Missing required scope: update:phone_providers"
      );
      await expect(provider.delete("pp_123", [])).rejects.toThrow(
        "Missing required scope: delete:phone_providers"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const provider = createPhoneProviderNamespace(
        createFakeClient({ id: "pp_123", name: "twilio" })
      );

      await expect(
        provider.get("pp_123", ["read:phone_providers"])
      ).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const provider = createPhoneProviderNamespace({ request: vi.fn() }, []);

      await expect(provider.update("pp_123", {})).rejects.toThrow(
        "Missing required scope: update:phone_providers"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const provider = createPhoneProviderNamespace(
        createFakeClient({ id: "pp_123" }),
        []
      );

      await expect(
        provider.update("pp_123", {}, ["update:phone_providers"])
      ).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const provider = createPhoneProviderNamespace(createFakeClient({ id: "pp_123" }), [
        "update:phone_providers",
      ]);

      await expect(provider.update("pp_123", {})).resolves.toBeDefined();
    });
  });
});
