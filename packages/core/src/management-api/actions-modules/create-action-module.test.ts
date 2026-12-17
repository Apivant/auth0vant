import { describe, expect, it } from "vitest";
import { buildCreateActionModuleRequest } from "./create-action-module.js";

describe("buildCreateActionModuleRequest", () => {
  it("strips fields the API sets itself or rejects, so a pulled file can be reused as a template", () => {
    const request = buildCreateActionModuleRequest({
      name: "ara-utils",
      code: "module.exports = {};",
      id: "should-never-be-sent",
      actions_using_module_total: 3,
      all_changes_published: true,
      latest_version_number: 11,
      latest_version: { id: "v1" },
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "ara-utils", code: "module.exports = {};" });
  });

  it("keeps publish - it's a real, supported field on this call, not a read-only leftover", () => {
    const request = buildCreateActionModuleRequest({
      name: "ara-utils",
      code: "module.exports = {};",
      publish: true,
    });

    expect(request.body).toEqual({
      name: "ara-utils",
      code: "module.exports = {};",
      publish: true,
    });
  });

  it("strips secrets[].updated_at so a pulled file's read-only shape never reaches this call", () => {
    const request = buildCreateActionModuleRequest({
      name: "ara-utils",
      code: "module.exports = {};",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }] as any,
    });

    expect(request.body).toEqual({
      name: "ara-utils",
      code: "module.exports = {};",
      secrets: [{ name: "API_KEY" }],
    });
  });
});
