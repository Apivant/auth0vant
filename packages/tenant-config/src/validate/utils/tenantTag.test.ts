import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../tenantConfigFile.js", () => ({
  loadTenantConfigFile: vi.fn(),
  TENANT_CONFIG_FILENAME: ".auth0vant.json",
}));

const { loadTenantConfigFile } = await import("../../tenantConfigFile.js");
const mockLoadTenantConfigFile = vi.mocked(loadTenantConfigFile);

const { normalizeTenantTag, resolveConfiguredTenantTag } = await import(
  "./tenantTag.js"
);

describe("normalizeTenantTag", () => {
  it.each([
    ["dev", "dev"],
    ["stage", "stage"],
    ["prod", "prod"],
    ["development", "dev"],
    ["staging", "stage"],
    ["production", "prod"],
  ])("maps %s to %s", (input, expected) => {
    expect(normalizeTenantTag(input)).toBe(expected);
  });

  it.each(["", "qa", "Production", "DEV"])(
    "returns undefined for an unrecognized value %j",
    (input) => {
      expect(normalizeTenantTag(input)).toBeUndefined();
    }
  );
});

describe("resolveConfiguredTenantTag", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns undefined when there's no tenant_tag at all", () => {
    mockLoadTenantConfigFile.mockReturnValue({});
    expect(resolveConfiguredTenantTag("./tenants/example", "./tenants")).toBeUndefined();
  });

  it("reads and normalizes tenant_tag from the merged config", () => {
    mockLoadTenantConfigFile.mockReturnValue({ tenant_tag: "staging" });
    expect(resolveConfiguredTenantTag("./tenants/example", "./tenants")).toBe("stage");
  });

  it("warns and returns undefined for an unrecognized tenant_tag", () => {
    mockLoadTenantConfigFile.mockReturnValue({ tenant_tag: "qa" });

    expect(resolveConfiguredTenantTag("./tenants/example", "./tenants")).toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("not recognized"));
  });
});
