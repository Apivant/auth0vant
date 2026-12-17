import { describe, expect, it } from "vitest";

import { resolveTenantName, type TenantDomainEntry } from "./resolveTenantName.js";

const tenants: TenantDomainEntry[] = [
  { name: "tenant-a", domain: "tenant-a.us.auth0.com" },
  { name: "tenant-b", domain: "tenant-b.us.auth0.com" },
  { name: "tenant-c", domain: undefined },
];

describe("resolveTenantName", () => {
  it("matches a hostname to its tenant, case-insensitively", () => {
    expect(resolveTenantName("TENANT-A.US.AUTH0.COM", tenants)).toBe("tenant-a");
  });

  it("returns 'unknown tenant' when no hostname is given", () => {
    expect(resolveTenantName(undefined, tenants)).toBe("unknown tenant");
  });

  it("returns 'unknown tenant' when no tenant's domain matches", () => {
    expect(resolveTenantName("someone-else.us.auth0.com", tenants)).toBe(
      "unknown tenant"
    );
  });

  it("skips tenants with no configured domain", () => {
    expect(resolveTenantName(undefined, [{ name: "tenant-c", domain: undefined }])).toBe(
      "unknown tenant"
    );
  });
});
