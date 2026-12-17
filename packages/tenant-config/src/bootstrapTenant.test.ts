import { describe, expect, it, vi } from "vitest";
import type { ExistingTenant } from "auth0vant/packages/core/src/index.js";
import {
  assertDeleteAccess,
  assertTokenHasWriteScope,
  assertWriteAccess,
  decodeTokenScopes,
  fetchTokenWithScopeRetry,
  pickTenantName,
  tenantSatisfiesAccess,
} from "./bootstrapTenant.js";

function fakeCache() {
  return { read: vi.fn(), write: vi.fn(), clear: vi.fn() };
}

const tenants: ExistingTenant[] = [
  { name: "acme", env: {} },
  { name: "other", env: {} },
];

function tokenWithScope(scope: string): string {
  const payload = Buffer.from(JSON.stringify({ scope })).toString("base64url");
  return `header.${payload}.signature`;
}

describe("pickTenantName", () => {
  it("returns the explicit name when it matches an existing tenant", () => {
    expect(pickTenantName(tenants, "other")).toBe("other");
  });

  it("throws when the explicit name doesn't match any existing tenant", () => {
    expect(() => pickTenantName(tenants, "missing")).toThrow(/No tenant directory found/);
  });

  it("auto-picks the only tenant when none was given", () => {
    expect(pickTenantName([tenants[0]])).toBe("acme");
  });

  it("returns null to signal a prompt is needed when multiple tenants exist and none was given", () => {
    expect(pickTenantName(tenants)).toBeNull();
  });

  it("throws when no tenant directories exist at all", () => {
    expect(() => pickTenantName([])).toThrow(/No tenant directories found/);
  });
});

describe("assertWriteAccess", () => {
  it("does nothing for a PUSH tenant", () => {
    expect(() => assertWriteAccess("my-tenant", "PUSH")).not.toThrow();
  });

  // DELETE sits above PUSH in the tenant-type hierarchy (DELETE can do everything PUSH can, plus
  // permanently delete), so a DELETE tenant satisfies a write-access check too.
  it("does nothing for a DELETE tenant", () => {
    expect(() => assertWriteAccess("my-tenant", "DELETE")).not.toThrow();
  });

  it("throws for a PULL tenant", () => {
    expect(() => assertWriteAccess("my-tenant", "PULL")).toThrow(/is a PULL tenant/);
  });

  it("throws when tenant_type is missing", () => {
    expect(() => assertWriteAccess("my-tenant", undefined)).toThrow(
      /missing or has an invalid "tenant_type"/
    );
  });
});

describe("assertDeleteAccess", () => {
  it("does nothing for a DELETE tenant", () => {
    expect(() => assertDeleteAccess("my-tenant", "DELETE")).not.toThrow();
  });

  it("throws for a PUSH tenant", () => {
    expect(() => assertDeleteAccess("my-tenant", "PUSH")).toThrow(/is a PUSH tenant/);
  });

  it("throws for a PULL tenant", () => {
    expect(() => assertDeleteAccess("my-tenant", "PULL")).toThrow(/is a PULL tenant/);
  });

  it("throws when tenant_type is missing", () => {
    expect(() => assertDeleteAccess("my-tenant", undefined)).toThrow(
      /missing or has an invalid "tenant_type"/
    );
  });
});

describe("tenantSatisfiesAccess", () => {
  it("allows any tenant type when no access is required", () => {
    expect(tenantSatisfiesAccess("PULL", {})).toBe(true);
    expect(tenantSatisfiesAccess(undefined, {})).toBe(true);
  });

  it("satisfies requireWriteAccess for PUSH or DELETE, not PULL or undefined", () => {
    expect(tenantSatisfiesAccess("PUSH", { requireWriteAccess: true })).toBe(true);
    expect(tenantSatisfiesAccess("DELETE", { requireWriteAccess: true })).toBe(true);
    expect(tenantSatisfiesAccess("PULL", { requireWriteAccess: true })).toBe(false);
    expect(tenantSatisfiesAccess(undefined, { requireWriteAccess: true })).toBe(false);
  });

  it("satisfies requireDeleteAccess only for DELETE", () => {
    expect(tenantSatisfiesAccess("DELETE", { requireDeleteAccess: true })).toBe(true);
    expect(tenantSatisfiesAccess("PUSH", { requireDeleteAccess: true })).toBe(false);
    expect(tenantSatisfiesAccess("PULL", { requireDeleteAccess: true })).toBe(false);
  });
});

describe("decodeTokenScopes", () => {
  it("splits the token's scope claim into an array", () => {
    const token = tokenWithScope("read:clients update:clients");
    expect(decodeTokenScopes(token)).toEqual(["read:clients", "update:clients"]);
  });

  it("returns an empty array when the token has no scope claim", () => {
    const token = tokenWithScope("");
    expect(decodeTokenScopes(token)).toEqual([]);
  });
});

describe("fetchTokenWithScopeRetry", () => {
  it("returns the first token as-is when needsWriteScope is false", async () => {
    const cache = fakeCache();
    const firstToken = tokenWithScope("read:clients");
    const fetchToken = vi.fn().mockResolvedValue(firstToken);

    const token = await fetchTokenWithScopeRetry(fetchToken, cache, false);

    expect(token).toBe(firstToken);
    expect(fetchToken).toHaveBeenCalledTimes(1);
    expect(cache.clear).not.toHaveBeenCalled();
  });

  it("returns the first token without retrying when it already has a write scope", async () => {
    const cache = fakeCache();
    const firstToken = tokenWithScope("read:clients update:clients");
    const fetchToken = vi.fn().mockResolvedValue(firstToken);

    const token = await fetchTokenWithScopeRetry(fetchToken, cache, true);

    expect(token).toBe(firstToken);
    expect(fetchToken).toHaveBeenCalledTimes(1);
    expect(cache.clear).not.toHaveBeenCalled();
  });

  it("clears the cache and fetches once more when the first token lacks a write scope", async () => {
    const cache = fakeCache();
    const secondToken = tokenWithScope("read:clients delete:clients");
    const fetchToken = vi
      .fn()
      .mockResolvedValueOnce(tokenWithScope("read:clients"))
      .mockResolvedValueOnce(secondToken);

    const token = await fetchTokenWithScopeRetry(fetchToken, cache, true);

    expect(cache.clear).toHaveBeenCalledTimes(1);
    expect(fetchToken).toHaveBeenCalledTimes(2);
    expect(token).toBe(secondToken);
  });

  it("gives up after one retry, returning the still-insufficient token rather than looping", async () => {
    const cache = fakeCache();
    const staleToken = tokenWithScope("read:clients");
    const fetchToken = vi.fn().mockResolvedValue(staleToken);

    const token = await fetchTokenWithScopeRetry(fetchToken, cache, true);

    expect(cache.clear).toHaveBeenCalledTimes(1);
    expect(fetchToken).toHaveBeenCalledTimes(2);
    expect(token).toBe(staleToken);
  });
});

describe("assertTokenHasWriteScope", () => {
  it("does nothing when the token has a write scope", () => {
    const token = tokenWithScope("read:clients update:clients");
    expect(() => assertTokenHasWriteScope("my-tenant", token)).not.toThrow();
  });

  it("throws when the token only has read scopes", () => {
    const token = tokenWithScope("read:clients read:grants");
    expect(() => assertTokenHasWriteScope("my-tenant", token)).toThrow(
      /only has read scopes/
    );
  });

  it("throws when the token has no scope claim at all", () => {
    const token = tokenWithScope("");
    expect(() => assertTokenHasWriteScope("my-tenant", token)).toThrow(
      /only has read scopes/
    );
  });

  it("names the given tenant type label in the message", () => {
    const token = tokenWithScope("read:clients");
    expect(() => assertTokenHasWriteScope("my-tenant", token, "DELETE")).toThrow(
      /is a DELETE tenant but/
    );
  });
});
