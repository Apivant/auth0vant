import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createResourceServersNamespace } from "./index.js";

const rawResourceServer = {
  id: "rs_abc123",
  name: "My API",
  identifier: "https://api.example.com",
  is_system: false,
};

const managementApiResourceServer = {
  id: "rs_mgmt",
  name: "Auth0 Management API",
  identifier: "https://example.us.auth0.com/api/v2/",
  is_system: true,
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createResourceServersNamespace", () => {
  it("get() returns the raw resource server", async () => {
    const resourceServers = createResourceServersNamespace(
      createFakeClient(rawResourceServer)
    );

    await expect(resourceServers.get("rs_abc123")).resolves.toEqual(rawResourceServer);
  });

  it("list() returns the raw array", async () => {
    const resourceServers = createResourceServersNamespace(
      createFakeClient([rawResourceServer])
    );

    await expect(resourceServers.list()).resolves.toEqual([rawResourceServer]);
  });

  describe("delete()", () => {
    it("deletes an ordinary resource server after confirming it isn't a system API", async () => {
      const request = vi
        .fn()
        .mockResolvedValueOnce(rawResourceServer) // the get() pre-check
        .mockResolvedValueOnce(undefined); // the actual delete
      const resourceServers = createResourceServersNamespace({ request });

      await resourceServers.delete("rs_abc123");

      expect(request).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ method: "GET", path: "/resource-servers/rs_abc123" })
      );
      expect(request).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ method: "DELETE", path: "/resource-servers/rs_abc123" })
      );
    });

    it("refuses to delete a system API, without ever issuing the delete request", async () => {
      const request = vi.fn().mockResolvedValue(managementApiResourceServer);
      const resourceServers = createResourceServersNamespace({ request });

      await expect(resourceServers.delete("rs_mgmt")).rejects.toThrow(
        /built-in API and can't be deleted/
      );
      expect(request).toHaveBeenCalledTimes(1);
    });
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const resourceServers = createResourceServersNamespace(
        createFakeClient(rawResourceServer)
      );

      await expect(resourceServers.get("rs_abc123")).resolves.toBeDefined();
      await expect(
        resourceServers.create({
          name: "My API",
          identifier: "https://api.example.com",
        })
      ).resolves.toBeDefined();
      await expect(
        resourceServers.update("rs_abc123", { name: "My API" })
      ).resolves.toBeDefined();
      await expect(resourceServers.delete("rs_abc123")).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const resourceServers = createResourceServersNamespace({ request: vi.fn() });

      await expect(resourceServers.get("rs_abc123", undefined, [])).rejects.toThrow(
        "Missing required scope: read:resource_servers"
      );
      await expect(
        resourceServers.create(
          { name: "My API", identifier: "https://api.example.com" },
          []
        )
      ).rejects.toThrow("Missing required scope: create:resource_servers");
      await expect(
        resourceServers.update("rs_abc123", { name: "My API" }, [])
      ).rejects.toThrow("Missing required scope: update:resource_servers");
      await expect(resourceServers.delete("rs_abc123", [])).rejects.toThrow(
        "Missing required scope: read:resource_servers"
      );
    });

    it("delete() needs both read (for its pre-check) and delete scopes", async () => {
      const request = vi.fn().mockResolvedValue(rawResourceServer);
      const resourceServers = createResourceServersNamespace({ request });

      await expect(
        resourceServers.delete("rs_abc123", ["read:resource_servers"])
      ).rejects.toThrow("Missing required scope: delete:resource_servers");
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const resourceServers = createResourceServersNamespace({ request: vi.fn() }, []);

      await expect(resourceServers.get("rs_abc123")).rejects.toThrow(
        "Missing required scope: read:resource_servers"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue(rawResourceServer);
      const resourceServers = createResourceServersNamespace({ request }, []);

      await expect(
        resourceServers.get("rs_abc123", undefined, ["read:resource_servers"])
      ).resolves.toBeDefined();
    });
  });
});
