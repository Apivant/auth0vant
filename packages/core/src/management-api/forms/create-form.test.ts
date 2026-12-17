import { describe, expect, it } from "vitest";
import { buildCreateFormRequest } from "./create-form.js";

describe("buildCreateFormRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateFormRequest({
      name: "My Form",
      id: "fm_should-never-be-sent",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      embedded_at: "2026-01-01T00:00:00.000Z",
      submitted_at: "2026-01-01T00:00:00.000Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "My Form" });
  });

  it("keeps the fields create actually accepts", () => {
    const request = buildCreateFormRequest({
      name: "My Form",
      nodes: [{ id: "step_1" }],
      style: { css: "" },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My Form",
      nodes: [{ id: "step_1" }],
      style: { css: "" },
    });
  });
});
