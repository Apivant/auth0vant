import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resolveTenantDomain } from "./resolveTenantDomain.js";

const testDir = "./test-tenant-resolvedomain";

beforeEach(() => {
  mkdirSync(testDir, { recursive: true });
});

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true });
});

function writeResourceServer(fileName: string, content: Record<string, unknown>) {
  mkdirSync(join(testDir, "resource-servers"), { recursive: true });
  writeFileSync(join(testDir, "resource-servers", fileName), JSON.stringify(content));
}

describe("resolveTenantDomain", () => {
  it("returns undefined when neither source is available", () => {
    expect(resolveTenantDomain(testDir)).toBeUndefined();
  });

  it("reads the domain from the Management API resource server's identifier", () => {
    writeResourceServer("Auth0 Management API.json", {
      name: "Auth0 Management API",
      identifier: "https://test.us.auth0.com/api/v2/",
      is_system: true,
    });

    expect(resolveTenantDomain(testDir)).toBe("test.us.auth0.com");
  });

  it("finds the system resource server regardless of its filename", () => {
    writeResourceServer("Some Renamed File.json", {
      identifier: "https://renamed.us.auth0.com/api/v2/",
      is_system: true,
    });

    expect(resolveTenantDomain(testDir)).toBe("renamed.us.auth0.com");
  });

  it("ignores a non-system resource server even if its identifier looks like the Management API", () => {
    writeResourceServer("Custom API.json", {
      identifier: "https://custom.us.auth0.com/api/v2/",
      is_system: false,
    });

    expect(resolveTenantDomain(testDir)).toBeUndefined();
  });

  it("falls back to .auth0vant.json's domain when resource-servers/ has no system entry", () => {
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ domain: "fallback.us.auth0.com" })
    );

    expect(resolveTenantDomain(testDir)).toBe("fallback.us.auth0.com");
  });

  it("prefers the resource server over .auth0vant.json when both are present", () => {
    writeResourceServer("Auth0 Management API.json", {
      identifier: "https://correct.us.auth0.com/api/v2/",
      is_system: true,
    });
    writeFileSync(
      join(testDir, ".auth0vant.json"),
      JSON.stringify({ domain: "stale.us.auth0.com" })
    );

    expect(resolveTenantDomain(testDir)).toBe("correct.us.auth0.com");
  });

  it("returns undefined when resource-servers/ exists but has no system entry and no fallback", () => {
    writeResourceServer("Custom API.json", {
      identifier: "https://custom.us.auth0.com/some-custom-audience",
      is_system: false,
    });

    expect(resolveTenantDomain(testDir)).toBeUndefined();
  });
});
