import { describe, expect, it } from "vitest";
import { buildUpdateCustomDomainRequest } from "./update-custom-domain.js";

describe("buildUpdateCustomDomainRequest", () => {
  it("strips every field update doesn't accept, so a pulled record can be pushed back as-is", () => {
    const request = buildUpdateCustomDomainRequest("cd_abc123", {
      custom_domain_id: "cd_abc123",
      domain: "login.example.com",
      primary: true,
      is_default: true,
      status: "ready",
      type: "auth0_managed_certs",
      origin_domain_name: "example.edge.tenants.us.auth0.com",
      verification: { status: "verified" },
      certificate: { status: "ready" },
      verification_method: "txt",
      tls_policy: "recommended",
      created_at: "2026-10-23T15:16:03.714Z",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ tls_policy: "recommended" });
  });

  it("keeps the fields update actually accepts", () => {
    const request = buildUpdateCustomDomainRequest("cd_abc123", {
      tls_policy: "recommended",
      custom_client_ip_header: "cf-connecting-ip",
      domain_metadata: { env: "demo" },
      relying_party_identifier: "login.example.com",
    });

    expect(request.body).toEqual({
      tls_policy: "recommended",
      custom_client_ip_header: "cf-connecting-ip",
      domain_metadata: { env: "demo" },
      relying_party_identifier: "login.example.com",
    });
  });
});
