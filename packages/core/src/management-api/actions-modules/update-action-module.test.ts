import { describe, expect, it } from "vitest";
import { buildUpdateActionModuleRequest } from "./update-action-module.js";

describe("buildUpdateActionModuleRequest", () => {
  it("strips fields this call never accepts, so a pulled file can be reused as a template", () => {
    const request = buildUpdateActionModuleRequest("mod-abc123", {
      id: "mod-abc123",
      name: "should-never-be-sent",
      code: "module.exports = {};",
      actions_using_module_total: 3,
      all_changes_published: true,
      latest_version_number: 11,
      latest_version: { id: "v1" },
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.path).toBe("/actions/modules/mod-abc123");
    expect(request.body).toEqual({ code: "module.exports = {};" });
  });

  it("keeps code, secrets, and dependencies - the only fields this call genuinely accepts", () => {
    const request = buildUpdateActionModuleRequest("mod-abc123", {
      code: "module.exports = {};",
      secrets: [{ name: "API_KEY", value: "x" }],
      dependencies: [{ name: "lodash", version: "4.17.21" }],
    });

    expect(request.body).toEqual({
      code: "module.exports = {};",
      secrets: [{ name: "API_KEY", value: "x" }],
      dependencies: [{ name: "lodash", version: "4.17.21" }],
    });
  });

  it("strips secrets[].updated_at so a pulled file's read-only shape never reaches this call", () => {
    const request = buildUpdateActionModuleRequest("mod-abc123", {
      code: "module.exports = {};",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }] as any,
    });

    expect(request.body).toEqual({
      code: "module.exports = {};",
      secrets: [{ name: "API_KEY" }],
    });
  });
});
