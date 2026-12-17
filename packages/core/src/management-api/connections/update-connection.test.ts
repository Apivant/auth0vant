import { describe, expect, it } from "vitest";
import { buildUpdateConnectionRequest } from "./update-connection.js";

describe("buildUpdateConnectionRequest", () => {
  it("strips fields update doesn't accept - id, name, and strategy are all immutable", () => {
    const request = buildUpdateConnectionRequest("con_abc123", {
      id: "con_abc123",
      name: "my-database",
      strategy: "auth0",
      display_name: "My Database",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      display_name: "My Database",
    });
  });

  it("strips enabled_clients - handled exclusively via the dedicated /connections/{id}/clients endpoint", () => {
    const request = buildUpdateConnectionRequest("con_abc123", {
      display_name: "My Database",
      enabled_clients: ["cl_abc123"],
    });

    expect(request.body).toEqual({
      display_name: "My Database",
    });
  });
});
