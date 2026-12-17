import { describe, expect, it } from "vitest";
import { buildCreateConnectionRequest } from "./create-connection.js";

describe("buildCreateConnectionRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateConnectionRequest({
      name: "my-database",
      strategy: "auth0",
      id: "con_should-never-be-sent",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "my-database",
      strategy: "auth0",
    });
  });

  it("strips enabled_clients - handled exclusively via the dedicated /connections/{id}/clients endpoint", () => {
    const request = buildCreateConnectionRequest({
      name: "my-database",
      strategy: "auth0",
      enabled_clients: ["cl_abc123"],
    });

    expect(request.body).toEqual({
      name: "my-database",
      strategy: "auth0",
    });
  });
});
