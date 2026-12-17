import { describe, expect, it } from "vitest";
import { buildUpdateActionRequest } from "./update-action.js";

describe("buildUpdateActionRequest", () => {
  it("strips fields this call never accepts, so a pulled file can be reused as a template", () => {
    const request = buildUpdateActionRequest("action-abc123", {
      id: "action-abc123",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: true,
      deployed_version: { id: "v1" },
      installed_integration_id: "int-1",
      integration: { id: "int-1" },
      status: "built",
      built_at: "2026-01-01T00:00:00.000Z",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      deploy: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.path).toBe("/actions/actions/action-abc123");
    expect(request.body).toEqual({
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
    });
  });

  it("keeps every field this call genuinely accepts", () => {
    const request = buildUpdateActionRequest("action-abc123", {
      name: "My Action",
      code: "module.exports = () => {};",
      runtime: "node22",
      dependencies: [{ name: "lodash", version: "4.17.21" }],
      secrets: [{ name: "API_KEY", value: "x" }],
      modules: [{ module_name: "ara-utils", module_version_number: 3 }],
    });

    expect(request.body).toEqual({
      name: "My Action",
      code: "module.exports = () => {};",
      runtime: "node22",
      dependencies: [{ name: "lodash", version: "4.17.21" }],
      secrets: [{ name: "API_KEY", value: "x" }],
      modules: [{ module_name: "ara-utils", module_version_number: 3 }],
    });
  });

  it("strips secrets[].updated_at so a pulled file's read-only shape never reaches this call", () => {
    const request = buildUpdateActionRequest("action-abc123", {
      name: "My Action",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }] as any,
    });

    expect(request.body).toEqual({
      name: "My Action",
      secrets: [{ name: "API_KEY" }],
    });
  });
});
