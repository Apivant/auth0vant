import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { writeTenantConfigValue } from "./tenantConfigFile.js";

const testDir = "./test-tenant-writeconfig";

beforeEach(() => {
  mkdirSync(testDir, { recursive: true });
});

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true });
});

describe("writeTenantConfigValue", () => {
  it("creates .auth0vant.json when it doesn't exist yet", async () => {
    await writeTenantConfigValue(testDir, "domain", "test.us.auth0.com");

    const written = JSON.parse(readFileSync(join(testDir, ".auth0vant.json"), "utf-8"));
    expect(written).toEqual({ domain: "test.us.auth0.com" });
  });

  it("preserves existing keys when setting a new one", async () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ validate: { skipCodes: ["a"] } })
    );

    await writeTenantConfigValue(testDir, "domain", "test.us.auth0.com");

    const written = JSON.parse(readFileSync(join(testDir, ".auth0vant.json"), "utf-8"));
    expect(written).toEqual({
      validate: { skipCodes: ["a"] },
      domain: "test.us.auth0.com",
    });
  });

  it("overwrites an existing value for the same key", async () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ domain: "old.us.auth0.com" })
    );

    await writeTenantConfigValue(testDir, "domain", "new.us.auth0.com");

    const written = JSON.parse(readFileSync(join(testDir, ".auth0vant.json"), "utf-8"));
    expect(written).toEqual({ domain: "new.us.auth0.com" });
  });
});
