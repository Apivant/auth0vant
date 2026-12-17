import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resolveTenantTag } from "./resolveTenantTag.js";

const testDir = "./test-tenant-resolvetag";

beforeEach(() => {
  mkdirSync(testDir, { recursive: true });
});

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true });
});

describe("resolveTenantTag", () => {
  it("returns undefined when .auth0vant.json doesn't exist", () => {
    expect(resolveTenantTag(testDir)).toBeUndefined();
  });

  it("reads tenant_tag from .auth0vant.json", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ tenant_tag: "prod" })
    );
    expect(resolveTenantTag(testDir)).toBe("prod");
  });

  it("returns whatever string is stored, with no normalization", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ tenant_tag: "production" })
    );
    expect(resolveTenantTag(testDir)).toBe("production");
  });

  it("returns undefined for an empty string", () => {
    writeFileSync(join(testDir, ".auth0vant.json"), JSON.stringify({ tenant_tag: "" }));
    expect(resolveTenantTag(testDir)).toBeUndefined();
  });

  it("returns undefined when .auth0vant.json has other keys but no tenant_tag", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ domain: "acme.us.auth0.com" })
    );
    expect(resolveTenantTag(testDir)).toBeUndefined();
  });
});
