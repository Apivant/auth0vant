import { describe, expect, it } from "vitest";
import { buildUpdateResourceServerRequest } from "./update-resource-server.js";

describe("buildUpdateResourceServerRequest", () => {
  it("strips fields the API doesn't accept on update, for an ordinary resource server", () => {
    const request = buildUpdateResourceServerRequest("rs_abc123", {
      name: "My API",
      token_lifetime: 3600,
      id: "rs_abc123",
      is_system: false,
      identifier: "https://api.example.com",
      client_id: "should-never-be-sent",
      token_lifetime_for_web: 3600,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My API",
      token_lifetime: 3600,
    });
  });

  it("restricts the Management API's own update to its small editable allowlist", () => {
    const request = buildUpdateResourceServerRequest("rs_mgmt", {
      name: "Auth0 Management API",
      is_system: true,
      identifier: "https://example.us.auth0.com/api/v2/",
      token_lifetime: 7200,
      skip_consent_for_verifiable_first_party_clients: true,
      scopes: [{ value: "read:users", description: "Read users" }],
      allow_offline_access: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      token_lifetime: 7200,
      skip_consent_for_verifiable_first_party_clients: true,
    });
  });

  it("drops subject_type_authorization/proof_of_possession/authorization_policy for the Management API - all three confirmed rejected against a real tenant, despite being in auth0-deploy-cli's own allowlist", () => {
    const request = buildUpdateResourceServerRequest("rs_mgmt", {
      name: "Auth0 Management API",
      is_system: true,
      token_lifetime: 86400,
      subject_type_authorization: {
        client: { policy: "require_client_grant" },
        user: { policy: "deny_all" },
      },
      proof_of_possession: { mechanism: "mtls", required: false },
      authorization_policy: { policy_id: "test-policy" },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ token_lifetime: 86400 });
  });

  it("restricts the My Account API's own update the same way", () => {
    const request = buildUpdateResourceServerRequest("rs_my_account", {
      name: "Auth0 My Account API",
      is_system: true,
      skip_consent_for_verifiable_first_party_clients: true,
      enforce_policies: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      skip_consent_for_verifiable_first_party_clients: true,
    });
  });

  it("drops only name for an unnamed is_system record", () => {
    const request = buildUpdateResourceServerRequest("rs_other_system", {
      name: "Some Other Built-in API",
      is_system: true,
      token_lifetime: 3600,
      enforce_policies: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      token_lifetime: 3600,
      enforce_policies: true,
    });
  });
});
