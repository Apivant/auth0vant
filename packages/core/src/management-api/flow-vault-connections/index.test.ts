import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createFlowVaultConnectionsNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createFlowVaultConnectionsNamespace", () => {
  it("returns the raw get() response", async () => {
    const connections = createFlowVaultConnectionsNamespace(
      createFakeClient({ id: "con_123", name: "My Connection", app_id: "SLACK" })
    );

    await expect(connections.get("con_123")).resolves.toEqual({
      id: "con_123",
      name: "My Connection",
      app_id: "SLACK",
    });
  });

  it("walks every page of list()", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce([{ id: "con_1" }])
      .mockResolvedValueOnce([]);
    const connections = createFlowVaultConnectionsNamespace({ request });

    await expect(connections.list()).resolves.toEqual([{ id: "con_1" }]);
  });

  it("returns the raw create() response", async () => {
    const connections = createFlowVaultConnectionsNamespace(
      createFakeClient({ id: "con_123", name: "My Connection", app_id: "SLACK" })
    );

    await expect(
      connections.create({ name: "My Connection", app_id: "SLACK" })
    ).resolves.toEqual({ id: "con_123", name: "My Connection", app_id: "SLACK" });
  });

  it("returns the raw update() response", async () => {
    const connections = createFlowVaultConnectionsNamespace(
      createFakeClient({ id: "con_123", name: "Renamed" })
    );

    await expect(connections.update("con_123", { name: "Renamed" })).resolves.toEqual({
      id: "con_123",
      name: "Renamed",
    });
  });

  it("calls delete() with no body", async () => {
    const connections = createFlowVaultConnectionsNamespace(createFakeClient(undefined));

    await expect(connections.delete("con_123")).resolves.toBeUndefined();
  });

  describe("scopes", () => {
    it("rejects each method when the given scopes are missing what it needs", async () => {
      const connections = createFlowVaultConnectionsNamespace({ request: vi.fn() });

      await expect(connections.get("con_123", [])).rejects.toThrow(
        "Missing required scope: read:flows_vault_connections"
      );
      await expect(connections.list({}, [])).rejects.toThrow(
        "Missing required scope: read:flows_vault_connections"
      );
      await expect(
        connections.create({ name: "x", app_id: "SLACK" }, [])
      ).rejects.toThrow("Missing required scope: create:flows_vault_connections");
      await expect(connections.update("con_123", {}, [])).rejects.toThrow(
        "Missing required scope: update:flows_vault_connections"
      );
      await expect(connections.delete("con_123", [])).rejects.toThrow(
        "Missing required scope: delete:flows_vault_connections"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const connections = createFlowVaultConnectionsNamespace(
        createFakeClient({ id: "con_123" })
      );

      await expect(
        connections.get("con_123", ["read:flows_vault_connections"])
      ).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const connections = createFlowVaultConnectionsNamespace({ request: vi.fn() }, []);

      await expect(connections.update("con_123", {})).rejects.toThrow(
        "Missing required scope: update:flows_vault_connections"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const connections = createFlowVaultConnectionsNamespace(
        createFakeClient({ id: "con_123" }),
        []
      );

      await expect(
        connections.update("con_123", {}, ["update:flows_vault_connections"])
      ).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const connections = createFlowVaultConnectionsNamespace(
        createFakeClient({ id: "con_123" }),
        ["update:flows_vault_connections"]
      );

      await expect(connections.update("con_123", {})).resolves.toBeDefined();
    });
  });
});
