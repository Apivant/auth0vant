import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createPromptsCustomTextNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createPromptsCustomTextNamespace", () => {
  it("returns the raw get() response", async () => {
    const customText = createPromptsCustomTextNamespace(
      createFakeClient({ login: { title: "Welcome" } })
    );

    await expect(customText.get("login", "en")).resolves.toEqual({
      login: { title: "Welcome" },
    });
  });

  it("echoes the pushed body back from set(), since PUT itself returns no body", async () => {
    const customText = createPromptsCustomTextNamespace(createFakeClient(undefined));

    await expect(
      customText.set("login", "en", { login: { title: "Welcome" } })
    ).resolves.toEqual({ login: { title: "Welcome" } });
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const customText = createPromptsCustomTextNamespace(
        createFakeClient({ login: { title: "Welcome" } })
      );

      await expect(customText.get("login", "en")).resolves.toBeDefined();
      await expect(
        customText.set("login", "en", { login: { title: "Welcome" } })
      ).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const customText = createPromptsCustomTextNamespace({ request: vi.fn() });

      await expect(customText.get("login", "en", [])).rejects.toThrow(
        "Missing required scope: read:prompts"
      );
      await expect(customText.set("login", "en", {}, [])).rejects.toThrow(
        "Missing required scope: update:prompts"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const customText = createPromptsCustomTextNamespace(
        createFakeClient({ login: { title: "Welcome" } })
      );

      await expect(
        customText.get("login", "en", ["read:prompts"])
      ).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const customText = createPromptsCustomTextNamespace({ request: vi.fn() }, []);

      await expect(customText.set("login", "en", {})).rejects.toThrow(
        "Missing required scope: update:prompts"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const customText = createPromptsCustomTextNamespace(
        createFakeClient(undefined),
        []
      );

      await expect(
        customText.set("login", "en", {}, ["update:prompts"])
      ).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const customText = createPromptsCustomTextNamespace(createFakeClient(undefined), [
        "update:prompts",
      ]);

      await expect(customText.set("login", "en", {})).resolves.toBeDefined();
    });
  });
});
