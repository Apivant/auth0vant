import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createTriggersNamespace } from "./index.js";

const binding = {
  id: "binding-abc123",
  trigger_id: "post-login",
  display_name: "My Action",
  action: { id: "action-abc123", name: "My Action" },
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

const trigger = {
  id: "post-login",
  version: "v3",
  status: "CURRENT",
  runtimes: ["node22"],
  default_runtime: "node22",
};

describe("createTriggersNamespace", () => {
  describe("listTriggers", () => {
    it("unwraps the { triggers } envelope", async () => {
      const triggers = createTriggersNamespace(createFakeClient({ triggers: [trigger] }));

      await expect(triggers.listTriggers()).resolves.toEqual([trigger]);
    });

    it("sends a GET with no query params", async () => {
      const request = vi.fn().mockResolvedValue({ triggers: [trigger] });
      const triggers = createTriggersNamespace({ request });

      await triggers.listTriggers();

      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({ method: "GET", path: "/actions/triggers" })
      );
    });

    it("rejects when the given scopes are missing read:actions", async () => {
      const triggers = createTriggersNamespace({ request: vi.fn() });

      await expect(triggers.listTriggers([])).rejects.toThrow(
        "Missing required scope: read:actions"
      );
    });
  });

  describe("listBindings", () => {
    it("unwraps the { bindings } envelope", async () => {
      const triggers = createTriggersNamespace(createFakeClient({ bindings: [binding] }));

      await expect(triggers.listBindings("post-login")).resolves.toEqual([binding]);
    });

    it("walks every page via paginateAll", async () => {
      const request = vi
        .fn()
        .mockResolvedValueOnce({
          bindings: Array.from({ length: 100 }, () => binding),
        })
        .mockResolvedValueOnce({ bindings: [binding] });
      const triggers = createTriggersNamespace({ request });

      const result = await triggers.listBindings("post-login");

      expect(result).toHaveLength(101);
      expect(request).toHaveBeenCalledTimes(2);
    });

    it("rejects when the given scopes are missing read:actions", async () => {
      const triggers = createTriggersNamespace({ request: vi.fn() });

      await expect(triggers.listBindings("post-login", undefined, [])).rejects.toThrow(
        "Missing required scope: read:actions"
      );
    });
  });

  describe("updateBindings", () => {
    it("sends the given bindings and unwraps the { bindings } envelope", async () => {
      const request = vi.fn().mockResolvedValue({ bindings: [binding] });
      const triggers = createTriggersNamespace({ request });

      const result = await triggers.updateBindings("post-login", [
        { ref: { type: "action_id", value: "action-abc123" } },
      ]);

      expect(result).toEqual([binding]);
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "PATCH",
          path: "/actions/triggers/post-login/bindings",
          body: { bindings: [{ ref: { type: "action_id", value: "action-abc123" } }] },
        })
      );
    });

    it("rejects when the given scopes are missing update:actions", async () => {
      const triggers = createTriggersNamespace({ request: vi.fn() });

      await expect(
        triggers.updateBindings(
          "post-login",
          [{ ref: { type: "action_id", value: "action-abc123" } }],
          []
        )
      ).rejects.toThrow("Missing required scope: update:actions");
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const triggers = createTriggersNamespace({ request: vi.fn() }, []);

      await expect(triggers.listBindings("post-login")).rejects.toThrow(
        "Missing required scope: read:actions"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue({ bindings: [] });
      const triggers = createTriggersNamespace({ request }, []);

      await expect(
        triggers.listBindings("post-login", undefined, ["read:actions"])
      ).resolves.toEqual([]);
    });
  });
});
