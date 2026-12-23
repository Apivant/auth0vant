import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./tenantConfigFile.js", () => ({
  loadTenantConfigFile: vi.fn(),
  TENANT_CONFIG_FILENAME: ".auth0vant.json",
}));

const { loadTenantConfigFile } = await import("./tenantConfigFile.js");
const mockLoadTenantConfigFile = vi.mocked(loadTenantConfigFile);

const { loadUnwritableSettingsFlags, removeTenantUnwritableFlags } =
  await import("./settingsFlagsConfig.js");

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.AUTH0_LOG;
});

describe("loadUnwritableSettingsFlags", () => {
  it("returns an empty list when there's no push key at all", () => {
    mockLoadTenantConfigFile.mockReturnValue({});
    expect(loadUnwritableSettingsFlags("./tenants/example")).toEqual([]);
  });

  it("returns an empty list when push has no settings key", () => {
    mockLoadTenantConfigFile.mockReturnValue({ push: {} });
    expect(loadUnwritableSettingsFlags("./tenants/example")).toEqual([]);
  });

  it("reads unwritableFlags from the merged config's push.settings key", () => {
    mockLoadTenantConfigFile.mockReturnValue({
      push: {
        settings: {
          unwritableFlags: ["enforce_client_authentication_on_passwordless_start"],
        },
      },
    });

    expect(loadUnwritableSettingsFlags("./tenants/example")).toEqual([
      "enforce_client_authentication_on_passwordless_start",
    ]);
  });

  it("warns and returns an empty list when unwritableFlags isn't an array", () => {
    mockLoadTenantConfigFile.mockReturnValue({
      push: { settings: { unwritableFlags: "oops" } },
    } as never);

    expect(loadUnwritableSettingsFlags("./tenants/example")).toEqual([]);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("must be an array")
    );
  });
});

describe("removeTenantUnwritableFlags", () => {
  it("strips only the flags this tenant's config lists as unwritable", () => {
    mockLoadTenantConfigFile.mockReturnValue({
      push: {
        settings: {
          unwritableFlags: ["enforce_client_authentication_on_passwordless_start"],
        },
      },
    });

    const result = removeTenantUnwritableFlags("./tenants/example", {
      friendly_name: "Apivant",
      flags: {
        enable_sso: true,
        enforce_client_authentication_on_passwordless_start: true,
      },
    });

    expect(result).toEqual({
      friendly_name: "Apivant",
      flags: { enable_sso: true },
    });
  });

  it("returns the record unchanged when there's no flags object", () => {
    mockLoadTenantConfigFile.mockReturnValue({
      push: { settings: { unwritableFlags: ["enable_sso"] } },
    });

    expect(
      removeTenantUnwritableFlags("./tenants/example", { friendly_name: "Apivant" })
    ).toEqual({ friendly_name: "Apivant" });
  });

  it("returns the record unchanged when no flags are configured as unwritable", () => {
    mockLoadTenantConfigFile.mockReturnValue({});

    const record = { flags: { enable_sso: true } };
    expect(removeTenantUnwritableFlags("./tenants/example", record)).toEqual(record);
  });

  it("logs each stripped flag when AUTH0_LOG=debug", () => {
    process.env.AUTH0_LOG = "debug";
    mockLoadTenantConfigFile.mockReturnValue({
      push: {
        settings: {
          unwritableFlags: ["enforce_client_authentication_on_passwordless_start"],
        },
      },
    });

    removeTenantUnwritableFlags("./tenants/example", {
      flags: { enforce_client_authentication_on_passwordless_start: true },
    });

    expect(console.log).toHaveBeenCalledOnce();
  });
});
