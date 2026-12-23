import { describe, expect, it } from "vitest";
import { buildCreateClientRequest } from "./create-client.js";

describe("buildCreateClientRequest", () => {
  it("strips fields the API sets itself or rejects, so a copied/pulled file can be reused as a template", () => {
    const request = buildCreateClientRequest({
      name: "My App",
      client_id: "should-never-be-sent",
      encrypted: true,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      third_party_security_mode: "permissive",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "My App" });
  });

  it("rejects client_secret", () => {
    expect(() =>
      buildCreateClientRequest({ name: "My App", client_secret: "x" } as never)
    ).toThrow(/rotate it through the dedicated rotate-secret endpoint/);
  });

  it("strips native_social_login for a third-party client", () => {
    const request = buildCreateClientRequest({
      name: "My App",
      is_first_party: false,
      native_social_login: { apple: { enabled: false }, facebook: { enabled: false } },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "My App", is_first_party: false });
  });

  it("keeps native_social_login for a first-party client", () => {
    const nativeSocialLogin = { apple: { enabled: false }, facebook: { enabled: false } };
    const request = buildCreateClientRequest({
      name: "My App",
      is_first_party: true,
      native_social_login: nativeSocialLogin,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My App",
      is_first_party: true,
      native_social_login: nativeSocialLogin,
    });
  });

  it("strips client_credentials for a spa (public client) even with no explicit auth method", () => {
    const request = buildCreateClientRequest({
      name: "My App",
      app_type: "spa",
      grant_types: ["authorization_code", "refresh_token", "client_credentials"],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My App",
      app_type: "spa",
      grant_types: ["authorization_code", "refresh_token"],
    });
  });
});
