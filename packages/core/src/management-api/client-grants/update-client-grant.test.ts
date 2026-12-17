import { describe, expect, it } from "vitest";
import { buildUpdateClientGrantRequest } from "./update-client-grant.js";

describe("buildUpdateClientGrantRequest", () => {
  it("strips fields not accepted on update, regardless of whether their value actually changed", () => {
    const request = buildUpdateClientGrantRequest("cgr_abc123", {
      id: "cgr_abc123",
      client_id: "cl_abc123",
      audience: "https://api.example.com",
      default_for: "third_party_clients",
      is_system: false,
      subject_type: "client",
      scope: ["read:things", "update:things"],
      allow_all_scopes: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      scope: ["read:things", "update:things"],
      allow_all_scopes: false,
    });
  });

  it("keeps the fields update actually accepts", () => {
    const request = buildUpdateClientGrantRequest("cgr_abc123", {
      scope: ["read:things"],
      organization_usage: "allow",
      allow_any_organization: true,
      authorization_details_types: ["payment_initiation"],
      allow_all_scopes: false,
    });

    expect(request.body).toEqual({
      scope: ["read:things"],
      organization_usage: "allow",
      allow_any_organization: true,
      authorization_details_types: ["payment_initiation"],
      allow_all_scopes: false,
    });
  });

  it("refuses to update a record marked is_system, with no partial-update carve-out", () => {
    expect(() =>
      buildUpdateClientGrantRequest("cgr_abc123", {
        is_system: true,
        scope: ["read:things"],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
    ).toThrow(/created by Auth0 itself/);
  });
});
