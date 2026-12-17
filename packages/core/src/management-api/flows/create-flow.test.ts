import { describe, expect, it } from "vitest";
import { buildCreateFlowRequest } from "./create-flow.js";

describe("buildCreateFlowRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateFlowRequest({
      name: "My Flow",
      id: "fl_should-never-be-sent",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      executed_at: "2026-01-01T00:00:00.000Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "My Flow" });
  });

  it("keeps name/actions", () => {
    const request = buildCreateFlowRequest({
      name: "My Flow",
      actions: [{ id: "a1" }],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My Flow",
      actions: [{ id: "a1" }],
    });
  });
});
