import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createPromptPartialsNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createPromptPartialsNamespace", () => {
  it("returns the raw get() response", async () => {
    const partials = createPromptPartialsNamespace(
      createFakeClient({ login: { "form-content-end": "{{ a }}" } })
    );

    await expect(partials.get("login")).resolves.toEqual({
      login: { "form-content-end": "{{ a }}" },
    });
  });

  it("echoes the pushed screens back from set(), since PUT itself returns no body", async () => {
    const partials = createPromptPartialsNamespace(createFakeClient(undefined));

    await expect(
      partials.set("login", { login: { "form-content-end": "{{ a }}" } })
    ).resolves.toEqual({ login: { "form-content-end": "{{ a }}" } });
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const partials = createPromptPartialsNamespace(
        createFakeClient({ login: { "form-content-end": "{{ a }}" } })
      );

      await expect(partials.get("login")).resolves.toBeDefined();
      await expect(
        partials.set("login", { login: { "form-content-end": "{{ a }}" } })
      ).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const partials = createPromptPartialsNamespace({ request: vi.fn() });

      await expect(partials.get("login", [])).rejects.toThrow(
        "Missing required scope: read:prompts"
      );
      await expect(partials.set("login", {}, [])).rejects.toThrow(
        "Missing required scope: update:prompts"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const partials = createPromptPartialsNamespace(
        createFakeClient({ login: { "form-content-end": "{{ a }}" } })
      );

      await expect(partials.get("login", ["read:prompts"])).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const partials = createPromptPartialsNamespace({ request: vi.fn() }, []);

      await expect(partials.set("login", {})).rejects.toThrow(
        "Missing required scope: update:prompts"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const partials = createPromptPartialsNamespace(createFakeClient(undefined), []);

      await expect(partials.set("login", {}, ["update:prompts"])).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const partials = createPromptPartialsNamespace(createFakeClient(undefined), [
        "update:prompts",
      ]);

      await expect(partials.set("login", {})).resolves.toBeDefined();
    });
  });
});
