import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createConnectionsNamespace } from "./index.js";

const rawConnection = {
  id: "con_abc123",
  name: "my-database",
  strategy: "auth0",
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createConnectionsNamespace", () => {
  it("get() returns the raw connection", async () => {
    const connections = createConnectionsNamespace(createFakeClient(rawConnection));

    await expect(connections.get("con_abc123")).resolves.toEqual(rawConnection);
  });

  it("list() unwraps the { connections } envelope - passing take always triggers it, same as client-grants", async () => {
    const request = vi.fn().mockResolvedValue({ connections: [rawConnection] });
    const connections = createConnectionsNamespace({ request });

    await expect(connections.list()).resolves.toEqual([rawConnection]);
  });

  it("list() treats a response with no connections key as empty, not a crash", async () => {
    const request = vi.fn().mockResolvedValue({});
    const connections = createConnectionsNamespace({ request });

    await expect(connections.list()).resolves.toEqual([]);
  });

  it("list() walks every page using the API's own opaque next cursor, not a derived id", async () => {
    const firstPage = Array.from({ length: 50 }, (_, i) => ({
      id: `con_${i}`,
      name: `connection-${i}`,
      strategy: "auth0",
    }));
    const secondPage = [{ id: "con_50", name: "connection-50", strategy: "auth0" }];
    const request = vi
      .fn()
      .mockResolvedValueOnce({ connections: firstPage, next: "opaque-cursor-token" })
      .mockResolvedValueOnce({ connections: secondPage });
    const connections = createConnectionsNamespace({ request });

    const result = await connections.list({ take: 50 });

    expect(result).toHaveLength(51);
    expect(request).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ query: expect.objectContaining({ from: undefined }) })
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        query: expect.objectContaining({ from: "opaque-cursor-token" }),
      })
    );
  });

  it("list() forwards a strategy filter straight through", async () => {
    const request = vi.fn().mockResolvedValue({ connections: [rawConnection] });
    const connections = createConnectionsNamespace({ request });

    await connections.list({ strategy: ["auth0"] });

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ strategy: ["auth0"] }) })
    );
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const connections = createConnectionsNamespace(createFakeClient(rawConnection));

      await expect(connections.get("con_abc123")).resolves.toBeDefined();
      await expect(
        connections.create({ name: "my-database", strategy: "auth0" })
      ).resolves.toBeDefined();
      await expect(
        connections.update("con_abc123", { display_name: "My Database" })
      ).resolves.toBeDefined();
      await expect(connections.delete("con_abc123")).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const connections = createConnectionsNamespace({ request: vi.fn() });

      await expect(connections.get("con_abc123", undefined, [])).rejects.toThrow(
        "Missing required scope: read:connections"
      );
      await expect(
        connections.create({ name: "my-database", strategy: "auth0" }, [])
      ).rejects.toThrow("Missing required scope: create:connections");
      await expect(
        connections.update("con_abc123", { display_name: "My Database" }, [])
      ).rejects.toThrow("Missing required scope: update:connections");
      await expect(connections.delete("con_abc123", [])).rejects.toThrow(
        "Missing required scope: delete:connections"
      );
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const connections = createConnectionsNamespace({ request: vi.fn() }, []);

      await expect(connections.delete("con_abc123")).rejects.toThrow(
        "Missing required scope: delete:connections"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue(undefined);
      const connections = createConnectionsNamespace({ request }, []);

      await expect(
        connections.delete("con_abc123", ["delete:connections"])
      ).resolves.toBeUndefined();
    });
  });
});
