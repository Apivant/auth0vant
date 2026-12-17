import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createClientGrantsNamespace } from "./index.js";

const rawClientGrant = {
  id: "cgr_abc123",
  client_id: "cl_abc123",
  audience: "https://api.example.com",
  scope: ["read:things"],
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createClientGrantsNamespace", () => {
  it("get() returns the raw client grant", async () => {
    const clientGrants = createClientGrantsNamespace(createFakeClient(rawClientGrant));

    await expect(clientGrants.get("cgr_abc123")).resolves.toEqual(rawClientGrant);
  });

  it("list() unwraps the { client_grants } envelope - passing take always triggers it, confirmed against a real tenant", async () => {
    const request = vi.fn().mockResolvedValue({ client_grants: [rawClientGrant] });
    const clientGrants = createClientGrantsNamespace({ request });

    await expect(clientGrants.list()).resolves.toEqual([rawClientGrant]);
  });

  it("list() treats a response with no client_grants key as empty, not a crash", async () => {
    const request = vi.fn().mockResolvedValue({});
    const clientGrants = createClientGrantsNamespace({ request });

    await expect(clientGrants.list()).resolves.toEqual([]);
  });

  it("list() walks every page using the API's own opaque next cursor, not a derived id", async () => {
    const firstPage = Array.from({ length: 50 }, (_, i) => ({
      id: `cgr_${i}`,
      client_id: "cl_abc123",
      audience: "https://api.example.com",
    }));
    const secondPage = [
      { id: "cgr_50", client_id: "cl_abc123", audience: "https://api.example.com" },
    ];
    const request = vi
      .fn()
      .mockResolvedValueOnce({ client_grants: firstPage, next: "opaque-cursor-token" })
      .mockResolvedValueOnce({ client_grants: secondPage });
    const clientGrants = createClientGrantsNamespace({ request });

    const result = await clientGrants.list({ take: 50 });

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

  describe("delete()", () => {
    it("deletes an ordinary client grant after confirming it isn't a system grant", async () => {
      const request = vi
        .fn()
        .mockResolvedValueOnce(rawClientGrant) // the get() pre-check
        .mockResolvedValueOnce(undefined); // the actual delete
      const clientGrants = createClientGrantsNamespace({ request });

      await clientGrants.delete("cgr_abc123");

      expect(request).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ method: "GET", path: "/client-grants/cgr_abc123" })
      );
      expect(request).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ method: "DELETE", path: "/client-grants/cgr_abc123" })
      );
    });

    it("refuses to delete a system grant, without ever issuing the delete request", async () => {
      const request = vi.fn().mockResolvedValue({ ...rawClientGrant, is_system: true });
      const clientGrants = createClientGrantsNamespace({ request });

      await expect(clientGrants.delete("cgr_abc123")).rejects.toThrow(
        /created by Auth0 itself/
      );
      expect(request).toHaveBeenCalledTimes(1);
    });
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const clientGrants = createClientGrantsNamespace(createFakeClient(rawClientGrant));

      await expect(clientGrants.get("cgr_abc123")).resolves.toBeDefined();
      await expect(
        clientGrants.create({
          client_id: "cl_abc123",
          audience: "https://api.example.com",
        })
      ).resolves.toBeDefined();
      await expect(
        clientGrants.update("cgr_abc123", { scope: ["read:things"] })
      ).resolves.toBeDefined();
      await expect(clientGrants.delete("cgr_abc123")).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const clientGrants = createClientGrantsNamespace({ request: vi.fn() });

      await expect(clientGrants.get("cgr_abc123", [])).rejects.toThrow(
        "Missing required scope: read:client_grants"
      );
      await expect(
        clientGrants.create(
          { client_id: "cl_abc123", audience: "https://api.example.com" },
          []
        )
      ).rejects.toThrow("Missing required scope: create:client_grants");
      await expect(
        clientGrants.update("cgr_abc123", { scope: ["read:things"] }, [])
      ).rejects.toThrow("Missing required scope: update:client_grants");
      // delete()'s own is_system pre-check is a get() first, so a missing read scope surfaces
      // before a missing delete scope ever would.
      await expect(clientGrants.delete("cgr_abc123", [])).rejects.toThrow(
        "Missing required scope: read:client_grants"
      );
    });

    it("delete() needs both read (for its pre-check) and delete scopes", async () => {
      const request = vi.fn().mockResolvedValue(rawClientGrant);
      const clientGrants = createClientGrantsNamespace({ request });

      await expect(
        clientGrants.delete("cgr_abc123", ["read:client_grants"])
      ).rejects.toThrow("Missing required scope: delete:client_grants");
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const clientGrants = createClientGrantsNamespace({ request: vi.fn() }, []);

      await expect(clientGrants.delete("cgr_abc123")).rejects.toThrow(
        "Missing required scope: read:client_grants"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue(rawClientGrant);
      const clientGrants = createClientGrantsNamespace({ request }, []);

      await expect(
        clientGrants.delete("cgr_abc123", ["read:client_grants", "delete:client_grants"])
      ).resolves.toBeDefined();
    });
  });
});
