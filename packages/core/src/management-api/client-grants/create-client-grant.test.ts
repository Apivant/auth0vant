import { describe, expect, it } from "vitest";
import { buildCreateClientGrantRequest } from "./create-client-grant.js";

describe("buildCreateClientGrantRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateClientGrantRequest({
      client_id: "cl_abc123",
      audience: "https://api.example.com",
      id: "cgr_should-never-be-sent",
      is_system: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      client_id: "cl_abc123",
      audience: "https://api.example.com",
    });
  });

  it("keeps the fields create actually accepts", () => {
    const request = buildCreateClientGrantRequest({
      client_id: "cl_abc123",
      audience: "https://api.example.com",
      scope: ["read:things"],
      subject_type: "client",
    });

    expect(request.body).toEqual({
      client_id: "cl_abc123",
      audience: "https://api.example.com",
      scope: ["read:things"],
      subject_type: "client",
    });
  });

  it("refuses to create a record marked is_system", () => {
    expect(() =>
      buildCreateClientGrantRequest({
        client_id: "cl_abc123",
        audience: "https://api.example.com",
        is_system: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
    ).toThrow(/created by Auth0 itself/);
  });
});
