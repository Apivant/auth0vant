import { describe, expect, it } from "vitest";
import { buildUpdateFormRequest } from "./update-form.js";

describe("buildUpdateFormRequest", () => {
  it("strips fields the API doesn't accept on update", () => {
    const request = buildUpdateFormRequest("fm_abc123", {
      name: "Renamed Form",
      id: "fm_abc123",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      embedded_at: "2026-01-01T00:00:00.000Z",
      submitted_at: "2026-01-01T00:00:00.000Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "Renamed Form" });
  });

  it("keeps the fields update actually accepts", () => {
    const request = buildUpdateFormRequest("fm_abc123", {
      name: "Renamed Form",
      nodes: [{ id: "step_1" }],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "Renamed Form",
      nodes: [{ id: "step_1" }],
    });
  });
});
