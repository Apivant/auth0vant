import { describe, expect, it } from "vitest";
import { buildCreateResourceServerRequest } from "./create-resource-server.js";

describe("buildCreateResourceServerRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateResourceServerRequest({
      name: "My API",
      identifier: "https://api.example.com",
      id: "rs_should-never-be-sent",
      is_system: false,
      client_id: "should-never-be-sent",
      token_lifetime_for_web: 3600,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My API",
      identifier: "https://api.example.com",
    });
  });

  it("keeps the fields create actually accepts", () => {
    const request = buildCreateResourceServerRequest({
      name: "My API",
      identifier: "https://api.example.com",
      token_lifetime: 3600,
      scopes: [{ value: "read:things", description: "Read things" }],
    });

    expect(request.body).toEqual({
      name: "My API",
      identifier: "https://api.example.com",
      token_lifetime: 3600,
      scopes: [{ value: "read:things", description: "Read things" }],
    });
  });

  it("refuses to create a record marked is_system", () => {
    expect(() =>
      buildCreateResourceServerRequest({
        name: "Auth0 Management API",
        identifier: "https://example.us.auth0.com/api/v2/",
        is_system: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
    ).toThrow(/already exists on every tenant/);
  });
});
