import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resolveTenantType } from "./resolveTenantType.js";

const testDir = "./test-tenant-resolvetype";

beforeEach(() => {
  mkdirSync(testDir, { recursive: true });
});

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true });
});

describe("resolveTenantType", () => {
  it("returns undefined when .auth0vant.json doesn't exist", () => {
    expect(resolveTenantType(testDir)).toBeUndefined();
  });

  it("reads tenant_type from .auth0vant.json", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ tenant_type: "PUSH" })
    );
    expect(resolveTenantType(testDir)).toBe("PUSH");
  });

  it("reads a PULL tenant_type too", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ tenant_type: "PULL" })
    );
    expect(resolveTenantType(testDir)).toBe("PULL");
  });

  it("returns undefined for an invalid tenant_type value", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ tenant_type: "READ_ONLY" })
    );
    expect(resolveTenantType(testDir)).toBeUndefined();
  });

  it("returns undefined when .auth0vant.json has other keys but no tenant_type", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ domain: "acme.us.auth0.com" })
    );
    expect(resolveTenantType(testDir)).toBeUndefined();
  });
});
