import { describe, expect, it } from "vitest";
import { buildUpdateConnectionClientsRequest } from "./update-connection-clients.js";

describe("buildUpdateConnectionClientsRequest", () => {
  it("builds a PATCH request with the given client_id/status diff entries", () => {
    const request = buildUpdateConnectionClientsRequest("con_abc123", [
      { client_id: "cl_1", status: true },
      { client_id: "cl_2", status: false },
    ]);

    expect(request).toEqual({
      method: "PATCH",
      path: "/connections/con_abc123/clients",
      body: [
        { client_id: "cl_1", status: true },
        { client_id: "cl_2", status: false },
      ],
    });
  });

  it("requires update:connections", () => {
    expect(() => buildUpdateConnectionClientsRequest("con_abc123", [], [])).toThrow(
      "Missing required scope: update:connections"
    );
  });
});
