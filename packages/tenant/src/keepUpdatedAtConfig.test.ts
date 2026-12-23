import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./tenantConfigFile.js", () => ({
  loadTenantConfigFile: vi.fn(),
  TENANT_CONFIG_FILENAME: ".auth0vant.json",
}));

const { loadTenantConfigFile } = await import("./tenantConfigFile.js");
const mockLoadTenantConfigFile = vi.mocked(loadTenantConfigFile);

const { resolveKeepUpdatedAt } = await import("./keepUpdatedAtConfig.js");

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("resolveKeepUpdatedAt", () => {
  it("defaults to false when keepUpdatedAt isn't set", () => {
    mockLoadTenantConfigFile.mockReturnValue({});
    expect(resolveKeepUpdatedAt("./tenants/example")).toBe(false);
  });

  it("reads keepUpdatedAt from the merged config", () => {
    mockLoadTenantConfigFile.mockReturnValue({ keepUpdatedAt: true });
    expect(resolveKeepUpdatedAt("./tenants/example")).toBe(true);
  });

  it("warns and defaults to false when keepUpdatedAt isn't a boolean", () => {
    mockLoadTenantConfigFile.mockReturnValue({ keepUpdatedAt: "yes" } as never);

    expect(resolveKeepUpdatedAt("./tenants/example")).toBe(false);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("must be a boolean")
    );
  });
});
