import { describe, expect, it } from "vitest";
import { buildUpdateFlowRequest } from "./update-flow.js";

describe("buildUpdateFlowRequest", () => {
  it("strips fields the API doesn't accept on update", () => {
    const request = buildUpdateFlowRequest("fl_abc123", {
      name: "Renamed Flow",
      id: "fl_abc123",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      executed_at: "2026-01-01T00:00:00.000Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "Renamed Flow" });
  });

  it("keeps name/actions", () => {
    const request = buildUpdateFlowRequest("fl_abc123", {
      name: "Renamed Flow",
      actions: [{ id: "a1" }],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "Renamed Flow",
      actions: [{ id: "a1" }],
    });
  });
});
