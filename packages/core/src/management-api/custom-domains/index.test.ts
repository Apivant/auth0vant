import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createCustomDomainsNamespace } from "./index.js";

const rawCustomDomain = {
  custom_domain_id: "cd_abc123",
  domain: "login.example.com",
  primary: true,
  status: "ready",
  type: "auth0_managed_certs",
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createCustomDomainsNamespace", () => {
  it("get() returns the raw custom domain", async () => {
    const customDomains = createCustomDomainsNamespace(createFakeClient(rawCustomDomain));

    await expect(customDomains.get("cd_abc123")).resolves.toEqual(rawCustomDomain);
  });

  it("list() returns the raw array", async () => {
    const customDomains = createCustomDomainsNamespace(
      createFakeClient([rawCustomDomain])
    );

    await expect(customDomains.list()).resolves.toEqual([rawCustomDomain]);
  });

  it("setDefault() sends the given domain to the /custom-domains/default endpoint", async () => {
    const request = vi.fn().mockResolvedValue(rawCustomDomain);
    const customDomains = createCustomDomainsNamespace({ request });

    await customDomains.setDefault({ domain: "login.example.com" });

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "PATCH",
        path: "/custom-domains/default",
        body: { domain: "login.example.com" },
      })
    );
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const customDomains = createCustomDomainsNamespace(
        createFakeClient(rawCustomDomain)
      );

      await expect(customDomains.get("cd_abc123")).resolves.toBeDefined();
      await expect(
        customDomains.create({ domain: "login.example.com", type: "auth0_managed_certs" })
      ).resolves.toBeDefined();
      await expect(
        customDomains.update("cd_abc123", { tls_policy: "recommended" })
      ).resolves.toBeDefined();
      await expect(customDomains.delete("cd_abc123")).resolves.toBeDefined();
      await expect(
        customDomains.setDefault({ domain: "login.example.com" })
      ).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const customDomains = createCustomDomainsNamespace({ request: vi.fn() });

      await expect(customDomains.get("cd_abc123", [])).rejects.toThrow(
        "Missing required scope: read:custom_domains"
      );
      await expect(
        customDomains.create(
          { domain: "login.example.com", type: "auth0_managed_certs" },
          []
        )
      ).rejects.toThrow("Missing required scope: create:custom_domains");
      await expect(
        customDomains.update("cd_abc123", { tls_policy: "recommended" }, [])
      ).rejects.toThrow("Missing required scope: update:custom_domains");
      await expect(customDomains.delete("cd_abc123", [])).rejects.toThrow(
        "Missing required scope: delete:custom_domains"
      );
      await expect(
        customDomains.setDefault({ domain: "login.example.com" }, [])
      ).rejects.toThrow("Missing required scope: update:custom_domains");
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const customDomains = createCustomDomainsNamespace({ request: vi.fn() }, []);

      await expect(customDomains.delete("cd_abc123")).rejects.toThrow(
        "Missing required scope: delete:custom_domains"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue(undefined);
      const customDomains = createCustomDomainsNamespace({ request }, []);

      await expect(
        customDomains.delete("cd_abc123", ["delete:custom_domains"])
      ).resolves.toBeUndefined();
    });
  });
});
