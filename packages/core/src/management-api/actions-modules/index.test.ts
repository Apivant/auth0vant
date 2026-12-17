import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createActionModulesNamespace } from "./index.js";

const rawModule = {
  id: "mod-abc123",
  name: "ara-utils",
  code: "module.exports = {};",
  dependencies: [{ name: "auth0", version: "5.10.0" }],
  secrets: [{ name: "ARA_BASE_URL", updated_at: "2026-01-01T00:00:00.000Z" }],
  actions_using_module_total: 3,
  all_changes_published: true,
  latest_version_number: 11,
  latest_version: { id: "v1", version_number: 11, code: "module.exports = {};" },
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-02-01T00:00:00.000Z",
};

const strippedModule = {
  id: "mod-abc123",
  name: "ara-utils",
  code: "module.exports = {};",
  dependencies: [{ name: "auth0", version: "5.10.0" }],
  secrets: [{ name: "ARA_BASE_URL", updated_at: "2026-01-01T00:00:00.000Z" }],
  actions_using_module_total: 3,
  all_changes_published: true,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-02-01T00:00:00.000Z",
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createActionModulesNamespace", () => {
  it("strips latest_version and latest_version_number from get(), but keeps every other field", async () => {
    const actionModules = createActionModulesNamespace(createFakeClient(rawModule));

    const result = await actionModules.get("mod-abc123");

    expect(result).toEqual(strippedModule);
  });

  it("unwraps the { modules, total, ... } envelope and strips latest_version/latest_version_number from each one", async () => {
    const actionModules = createActionModulesNamespace(
      createFakeClient({ modules: [rawModule], total: 1, page: 0, per_page: 100 })
    );

    const result = await actionModules.list();

    expect(result).toEqual([strippedModule]);
  });

  it("strips latest_version/latest_version_number from create()'s and update()'s responses too", async () => {
    const actionModules = createActionModulesNamespace(createFakeClient(rawModule));

    await expect(
      actionModules.create({ name: "ara-utils", code: "module.exports = {};" })
    ).resolves.toEqual(strippedModule);
    await expect(
      actionModules.update("mod-abc123", { code: "module.exports = {};" })
    ).resolves.toEqual(strippedModule);
  });

  it("passes publishVersion's response through unstripped - it's a version receipt, not a local config record", async () => {
    const versionResponse = { id: "v2", module_id: "mod-abc123", version_number: 12 };
    const actionModules = createActionModulesNamespace(createFakeClient(versionResponse));

    await expect(actionModules.publishVersion("mod-abc123")).resolves.toEqual(
      versionResponse
    );
  });

  it("unwraps the { versions, total, ... } envelope for listVersions() and walks every page", async () => {
    const page0 = Array.from({ length: 2 }, (_, i) => ({
      id: `v${i}`,
      module_id: "mod-abc123",
      version_number: i + 1,
    }));
    const request = vi
      .fn()
      .mockResolvedValueOnce({ versions: page0, total: 3, page: 0, per_page: 2 })
      .mockResolvedValueOnce({
        versions: [{ id: "v2", module_id: "mod-abc123", version_number: 3 }],
        total: 3,
        page: 1,
        per_page: 2,
      });
    const actionModules = createActionModulesNamespace({ request });

    const result = await actionModules.listVersions("mod-abc123", { per_page: 2 });

    expect(result).toEqual([
      ...page0,
      { id: "v2", module_id: "mod-abc123", version_number: 3 },
    ]);
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const actionModules = createActionModulesNamespace(createFakeClient(rawModule));

      await expect(actionModules.get("mod-abc123")).resolves.toBeDefined();
      await expect(
        actionModules.create({ name: "ara-utils", code: "x" })
      ).resolves.toBeDefined();
      await expect(
        actionModules.update("mod-abc123", { code: "x" })
      ).resolves.toBeDefined();
      await expect(actionModules.delete("mod-abc123")).resolves.toBeDefined();
      await expect(actionModules.publishVersion("mod-abc123")).resolves.toBeDefined();
      await expect(actionModules.listVersions("mod-abc123")).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const actionModules = createActionModulesNamespace({ request: vi.fn() });

      await expect(actionModules.get("mod-abc123", [])).rejects.toThrow(
        "Missing required scope: read:actions"
      );
      await expect(
        actionModules.create({ name: "ara-utils", code: "x" }, [])
      ).rejects.toThrow("Missing required scope: create:actions");
      await expect(actionModules.update("mod-abc123", { code: "x" }, [])).rejects.toThrow(
        "Missing required scope: update:actions"
      );
      await expect(actionModules.delete("mod-abc123", [])).rejects.toThrow(
        "Missing required scope: delete:actions"
      );
      await expect(actionModules.publishVersion("mod-abc123", [])).rejects.toThrow(
        "Missing required scope: update:actions"
      );
      await expect(
        actionModules.listVersions("mod-abc123", undefined, [])
      ).rejects.toThrow("Missing required scope: read:actions");
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const actionModules = createActionModulesNamespace(createFakeClient(rawModule));

      await expect(
        actionModules.get("mod-abc123", ["read:actions"])
      ).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const actionModules = createActionModulesNamespace({ request: vi.fn() }, []);

      await expect(actionModules.delete("mod-abc123")).rejects.toThrow(
        "Missing required scope: delete:actions"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const actionModules = createActionModulesNamespace({ request: vi.fn() }, []);

      await expect(
        actionModules.delete("mod-abc123", ["delete:actions"])
      ).resolves.toBeUndefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const actionModules = createActionModulesNamespace({ request: vi.fn() }, [
        "delete:actions",
      ]);

      await expect(actionModules.delete("mod-abc123")).resolves.toBeUndefined();
    });
  });
});
