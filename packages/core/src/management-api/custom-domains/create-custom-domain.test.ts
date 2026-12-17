import { describe, expect, it } from "vitest";
import { buildCreateCustomDomainRequest } from "./create-custom-domain.js";

describe("buildCreateCustomDomainRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateCustomDomainRequest({
      domain: "login.example.com",
      type: "auth0_managed_certs",
      custom_domain_id: "cd_should-never-be-sent",
      primary: true,
      is_default: true,
      status: "ready",
      origin_domain_name: "example.edge.tenants.us.auth0.com",
      verification: { status: "verified" },
      certificate: { status: "ready" },
      created_at: "2026-10-23T15:16:03.714Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      domain: "login.example.com",
      type: "auth0_managed_certs",
    });
  });

  it("keeps the fields create actually accepts", () => {
    const request = buildCreateCustomDomainRequest({
      domain: "login.example.com",
      type: "self_managed_certs",
      tls_policy: "recommended",
      relying_party_identifier: "login.example.com",
    });

    expect(request.body).toEqual({
      domain: "login.example.com",
      type: "self_managed_certs",
      tls_policy: "recommended",
      relying_party_identifier: "login.example.com",
    });
  });
});
