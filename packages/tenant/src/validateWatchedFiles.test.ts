import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./validate/runValidate.js", () => ({
  SUPPORTED_ENTITIES: ["clients", "actions", "grants"],
  getEntityFiles: vi.fn(),
  loadAndValidate: vi.fn(),
}));
vi.mock("./validate/utils/skipConfig.js", () => ({
  loadSkipConfig: vi.fn(),
  isFindingSkipped: vi.fn(),
}));
vi.mock("./validate/utils/tenantTag.js", () => ({
  resolveConfiguredTenantTag: vi.fn(),
}));

const { getEntityFiles, loadAndValidate } = await import("./validate/runValidate.js");
const { loadSkipConfig, isFindingSkipped } =
  await import("./validate/utils/skipConfig.js");
const { resolveConfiguredTenantTag } = await import("./validate/utils/tenantTag.js");

const mockGetEntityFiles = vi.mocked(getEntityFiles);
const mockLoadAndValidate = vi.mocked(loadAndValidate);
const mockLoadSkipConfig = vi.mocked(loadSkipConfig);
const mockIsFindingSkipped = vi.mocked(isFindingSkipped);
const mockResolveConfiguredTenantTag = vi.mocked(resolveConfiguredTenantTag);

const { validateWatchedFiles } = await import("./validateWatchedFiles.js");

function finding(code: string): import("./validate/utils/types.js").Finding {
  return { code, level: "critical", entityName: "Test", message: "test message" };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("validateWatchedFiles", () => {
  it("only validates watched entities that have local files, silently", async () => {
    mockGetEntityFiles.mockImplementation((_dir, entity) =>
      entity === "clients" ? ["My App.json"] : []
    );
    mockLoadAndValidate.mockResolvedValue([]);
    mockLoadSkipConfig.mockReturnValue({} as never);
    mockResolveConfiguredTenantTag.mockReturnValue("dev");

    await validateWatchedFiles(
      "./tenants/example",
      "./tenants",
      ["clients", "grants"],
      null
    );

    // "actions" was never watched, "grants" was watched but has no local files - only "clients"
    // gets validated.
    expect(mockLoadAndValidate).toHaveBeenCalledTimes(1);
    expect(mockLoadAndValidate).toHaveBeenCalledWith(
      "./tenants/example",
      "clients",
      null,
      "dev",
      expect.any(Function)
    );
    // Passed a silent logger, not raw console.log - calling it must not throw or print.
    const log = mockLoadAndValidate.mock.calls[0]![4];
    expect(() => log!("quiet")).not.toThrow();
  });

  it("filters out findings the tenant's skip config marks as skipped", async () => {
    mockGetEntityFiles.mockReturnValue(["a.json"]);
    mockLoadAndValidate.mockResolvedValue([finding("kept"), finding("skipped")]);
    mockLoadSkipConfig.mockReturnValue({} as never);
    mockIsFindingSkipped.mockImplementation((f) => f.code === "skipped");
    mockResolveConfiguredTenantTag.mockReturnValue(undefined);

    const findings = await validateWatchedFiles(
      "./tenants/example",
      "./tenants",
      ["clients"],
      null
    );

    expect(findings.map((f) => f.code)).toEqual(["kept"]);
  });

  it("returns an empty array when nothing watched has local files", async () => {
    mockGetEntityFiles.mockReturnValue([]);
    mockLoadSkipConfig.mockReturnValue({} as never);
    mockResolveConfiguredTenantTag.mockReturnValue(undefined);

    const findings = await validateWatchedFiles(
      "./tenants/example",
      "./tenants",
      ["clients", "actions"],
      null
    );

    expect(findings).toEqual([]);
    expect(mockLoadAndValidate).not.toHaveBeenCalled();
  });
});
