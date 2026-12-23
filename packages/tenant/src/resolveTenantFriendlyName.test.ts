import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resolveTenantFriendlyName } from "./resolveTenantFriendlyName.js";

const testDir = "./test-tenant-resolvefriendlyname";

beforeEach(() => {
  mkdirSync(testDir, { recursive: true });
});

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true });
});

function writeSettings(content: Record<string, unknown>) {
  mkdirSync(join(testDir, "settings"), { recursive: true });
  writeFileSync(join(testDir, "settings", "settings.json"), JSON.stringify(content));
}

describe("resolveTenantFriendlyName", () => {
  it("returns undefined when settings/settings.json doesn't exist", () => {
    expect(resolveTenantFriendlyName(testDir)).toBeUndefined();
  });

  it("reads friendly_name from settings/settings.json", () => {
    writeSettings({ friendly_name: "Apivant" });
    expect(resolveTenantFriendlyName(testDir)).toBe("Apivant");
  });

  it("returns undefined for an empty string", () => {
    writeSettings({ friendly_name: "" });
    expect(resolveTenantFriendlyName(testDir)).toBeUndefined();
  });

  it("returns undefined when settings.json has other keys but no friendly_name", () => {
    writeSettings({ idle_session_lifetime_in_minutes: 3 });
    expect(resolveTenantFriendlyName(testDir)).toBeUndefined();
  });

  it("returns undefined when settings.json is malformed", () => {
    mkdirSync(join(testDir, "settings"), { recursive: true });
    writeFileSync(join(testDir, "settings", "settings.json"), "{ not valid json");
    expect(resolveTenantFriendlyName(testDir)).toBeUndefined();
  });
});
