import { describe, expect, it } from "vitest";
import { buildCreateActionRequest } from "./create-action.js";

describe("buildCreateActionRequest", () => {
  it("strips fields the API sets itself or rejects, so a pulled file can be reused as a template", () => {
    const request = buildCreateActionRequest({
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      id: "should-never-be-sent",
      all_changes_deployed: true,
      deployed_version: { id: "v1" },
      installed_integration_id: "int-1",
      integration: { id: "int-1" },
      status: "built",
      built_at: "2026-01-01T00:00:00.000Z",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
    });
  });

  it("keeps deploy - it's a real, supported field on this call, not a read-only leftover", () => {
    const request = buildCreateActionRequest({
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      deploy: true,
    });

    expect(request.body).toEqual({
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      deploy: true,
    });
  });

  it("strips secrets[].updated_at so a pulled file's read-only shape never reaches this call", () => {
    const request = buildCreateActionRequest({
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }] as any,
    });

    expect(request.body).toEqual({
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      secrets: [{ name: "API_KEY" }],
    });
  });
});
