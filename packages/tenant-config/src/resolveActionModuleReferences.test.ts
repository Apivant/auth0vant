import { describe, expect, it, vi } from "vitest";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { resolveActionModuleReferences } from "./resolveActionModuleReferences.js";

function fakeApi(options: {
  modules?: Record<string, unknown>[];
  versionsByModuleId?: Record<string, Record<string, unknown>[]>;
}): Auth0ManagementApiClient {
  const list = vi.fn().mockResolvedValue(options.modules ?? []);
  const listVersions = vi
    .fn()
    .mockImplementation((moduleId: string) =>
      Promise.resolve(options.versionsByModuleId?.[moduleId] ?? [])
    );
  return { actionModules: { list, listVersions } } as unknown as Auth0ManagementApiClient;
}

describe("resolveActionModuleReferences", () => {
  it("returns the record unchanged when it has no modules array", async () => {
    const api = fakeApi({});
    const record = { name: "My Action" };

    await expect(resolveActionModuleReferences(api, record)).resolves.toBe(record);
  });

  it("returns the record unchanged when modules is empty", async () => {
    const api = fakeApi({});
    const record = { name: "My Action", modules: [] };

    await expect(resolveActionModuleReferences(api, record)).resolves.toBe(record);
  });

  it("resolves module_id/module_version_id by name + explicit module_version_number", async () => {
    const api = fakeApi({
      modules: [{ id: "mod1", name: "ara-utils" }],
      versionsByModuleId: {
        mod1: [
          { id: "ver1", version_number: 1 },
          { id: "ver2", version_number: 2 },
        ],
      },
    });

    const result = await resolveActionModuleReferences(api, {
      name: "My Action",
      modules: [{ module_name: "ara-utils", module_version_number: 1 }],
    });

    expect(result.modules).toEqual([
      {
        module_name: "ara-utils",
        module_id: "mod1",
        module_version_number: 1,
        module_version_id: "ver1",
      },
    ]);
  });

  it("resolves to the latest published version when module_version_number is omitted", async () => {
    const api = fakeApi({
      modules: [{ id: "mod1", name: "ara-utils" }],
      versionsByModuleId: {
        mod1: [
          { id: "ver1", version_number: 1 },
          { id: "ver3", version_number: 3 },
          { id: "ver2", version_number: 2 },
        ],
      },
    });

    const result = await resolveActionModuleReferences(api, {
      name: "My Action",
      modules: [{ module_name: "ara-utils" }],
    });

    expect(result.modules).toEqual([
      {
        module_name: "ara-utils",
        module_id: "mod1",
        module_version_number: 3,
        module_version_id: "ver3",
      },
    ]);
  });

  it("resolves every entry in a multi-module reference list", async () => {
    const api = fakeApi({
      modules: [
        { id: "mod1", name: "ara-utils" },
        { id: "mod2", name: "ara-http" },
      ],
      versionsByModuleId: {
        mod1: [{ id: "ver1", version_number: 1 }],
        mod2: [{ id: "over1", version_number: 1 }],
      },
    });

    const result = await resolveActionModuleReferences(api, {
      modules: [
        { module_name: "ara-utils", module_version_number: 1 },
        { module_name: "ara-http", module_version_number: 1 },
      ],
    });

    expect(result.modules).toEqual([
      {
        module_name: "ara-utils",
        module_id: "mod1",
        module_version_number: 1,
        module_version_id: "ver1",
      },
      {
        module_name: "ara-http",
        module_id: "mod2",
        module_version_number: 1,
        module_version_id: "over1",
      },
    ]);
  });

  it("throws a clear error when the referenced module doesn't exist in this tenant", async () => {
    const api = fakeApi({ modules: [] });

    await expect(
      resolveActionModuleReferences(api, {
        modules: [{ module_name: "missing-module", module_version_number: 1 }],
      })
    ).rejects.toThrow(/"missing-module" doesn't exist in this tenant/);
  });

  it("throws a clear error when the module has never been published", async () => {
    const api = fakeApi({ modules: [{ id: "mod1", name: "ara-utils" }] });

    await expect(
      resolveActionModuleReferences(api, {
        modules: [{ module_name: "ara-utils" }],
      })
    ).rejects.toThrow(/has never been published/);
  });

  it("throws a clear error when the requested version number doesn't exist", async () => {
    const api = fakeApi({
      modules: [{ id: "mod1", name: "ara-utils" }],
      versionsByModuleId: { mod1: [{ id: "ver1", version_number: 1 }] },
    });

    await expect(
      resolveActionModuleReferences(api, {
        modules: [{ module_name: "ara-utils", module_version_number: 5 }],
      })
    ).rejects.toThrow(/no published version 5/);
  });

  it("throws when a modules[] entry is missing module_name", async () => {
    const api = fakeApi({});

    await expect(
      resolveActionModuleReferences(api, {
        modules: [{ module_version_number: 1 }],
      })
    ).rejects.toThrow(/missing "module_name"/);
  });
});
