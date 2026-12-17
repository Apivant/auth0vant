import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { readTenantConfig } from "./readTenantConfig.js";

const testDir = "./test-tenant-readconfig";

function writeTenantConfigFile(domain: string | undefined) {
  writeFileSync(
    join(testDir, ".auth0vant.json"),
    JSON.stringify(domain === undefined ? {} : { domain })
  );
}

beforeEach(() => {
  mkdirSync(join(testDir, "custom-domains"), { recursive: true });
});

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true });
});

describe("readTenantConfig", () => {
  it("throws if .auth0vant.json has no domain", () => {
    expect(() => readTenantConfig(testDir)).toThrow("domain");
  });

  it("throws if .auth0vant.json domain is blank", () => {
    writeTenantConfigFile("");
    expect(() => readTenantConfig(testDir)).toThrow("domain");
  });

  it("uses tenantDomain as loginDomain when no custom domains file exists", () => {
    writeTenantConfigFile("test.us.auth0.com");
    const config = readTenantConfig(testDir);

    expect(config.tenantDomain).toBe("test.us.auth0.com");
    expect(config.loginDomain).toBe("test.us.auth0.com");
    expect(config.customDomains).toEqual([]);
  });

  it("uses tenantDomain as loginDomain when no default ready custom domain exists", () => {
    writeTenantConfigFile("test.us.auth0.com");
    writeFileSync(
      join(testDir, "custom-domains", "login.example.com.json"),
      JSON.stringify({
        domain: "login.example.com",
        is_default: true,
        status: "pending_verification",
      })
    );

    const config = readTenantConfig(testDir);

    expect(config.loginDomain).toBe("test.us.auth0.com");
    expect(config.customDomains).toEqual([]);
  });

  it("uses friendly_name from settings/settings.json when present", () => {
    writeTenantConfigFile("test.us.auth0.com");
    mkdirSync(join(testDir, "settings"), { recursive: true });
    writeFileSync(
      join(testDir, "settings", "settings.json"),
      JSON.stringify({ friendly_name: "My Tenant" })
    );

    const config = readTenantConfig(testDir);

    expect(config.friendlyName).toBe("My Tenant");
  });

  it("falls back to tenantDomain when settings/settings.json has no friendly_name", () => {
    writeTenantConfigFile("test.us.auth0.com");
    const config = readTenantConfig(testDir);

    expect(config.friendlyName).toBe("test.us.auth0.com");
  });

  it("uses custom domain as loginDomain when is_default and ready", () => {
    writeTenantConfigFile("test.us.auth0.com");
    writeFileSync(
      join(testDir, "custom-domains", "login.example.com.json"),
      JSON.stringify({ domain: "login.example.com", is_default: true, status: "ready" })
    );

    const config = readTenantConfig(testDir);

    expect(config.tenantDomain).toBe("test.us.auth0.com");
    expect(config.loginDomain).toBe("login.example.com");
    expect(config.customDomains).toEqual(["login.example.com"]);
  });

  it("returns all ready custom domains with default first", () => {
    writeTenantConfigFile("test.us.auth0.com");
    writeFileSync(
      join(testDir, "custom-domains", "login2.example.com.json"),
      JSON.stringify({ domain: "login2.example.com", is_default: false, status: "ready" })
    );
    writeFileSync(
      join(testDir, "custom-domains", "login.example.com.json"),
      JSON.stringify({ domain: "login.example.com", is_default: true, status: "ready" })
    );
    writeFileSync(
      join(testDir, "custom-domains", "login3.example.com.json"),
      JSON.stringify({
        domain: "login3.example.com",
        is_default: false,
        status: "pending_verification",
      })
    );

    const config = readTenantConfig(testDir);

    expect(config.loginDomain).toBe("login.example.com");
    expect(config.customDomains).toEqual(["login.example.com", "login2.example.com"]);
  });
});
