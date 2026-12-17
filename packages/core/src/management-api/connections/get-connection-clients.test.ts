import { describe, expect, it } from "vitest";
import { buildGetConnectionClientsRequest } from "./get-connection-clients.js";

describe("buildGetConnectionClientsRequest", () => {
  it("builds a GET request against the connection's own clients sub-resource", () => {
    const request = buildGetConnectionClientsRequest("con_abc123", { take: 50 });

    expect(request).toEqual({
      method: "GET",
      path: "/connections/con_abc123/clients",
      query: { take: 50 },
    });
  });

  it("requires read:connections", () => {
    expect(() => buildGetConnectionClientsRequest("con_abc123", undefined, [])).toThrow(
      "Missing required scope: read:connections"
    );
  });
});
