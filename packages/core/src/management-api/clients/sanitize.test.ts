import { describe, expect, it } from "vitest";

import {
  stripSecretEncoded,
  stripThirdPartyUnsupportedFields,
  stripTokenVaultPrivilegedAccess,
} from "./sanitize.js";

describe("stripSecretEncoded", () => {
  it("strips jwt_configuration.secret_encoded when present", () => {
    const body = stripSecretEncoded(
      { name: "My App", jwt_configuration: { secret_encoded: false, alg: "RS256" } },
      "test"
    );

    expect(body).toEqual({ name: "My App", jwt_configuration: { alg: "RS256" } });
  });

  it("leaves a body with no jwt_configuration.secret_encoded untouched", () => {
    const body = { name: "My App", jwt_configuration: { alg: "RS256" } };

    expect(stripSecretEncoded(body, "test")).toEqual(body);
  });
});

describe("stripTokenVaultPrivilegedAccess", () => {
  it("strips token_vault_privileged_access when present", () => {
    const body = stripTokenVaultPrivilegedAccess(
      { name: "My App", token_vault_privileged_access: { credentials: "x" } },
      "test"
    );

    expect(body).toEqual({ name: "My App" });
  });

  it("leaves a body with no token_vault_privileged_access untouched", () => {
    const body = { name: "My App" };

    expect(stripTokenVaultPrivilegedAccess(body, "test")).toEqual(body);
  });
});

describe("stripThirdPartyUnsupportedFields", () => {
  it("strips native_social_login and sso from a third-party client (is_first_party: false)", () => {
    const body = stripThirdPartyUnsupportedFields(
      {
        name: "My App",
        is_first_party: false,
        native_social_login: { apple: { enabled: false } },
        sso: true,
      },
      "test"
    );

    expect(body).toEqual({ name: "My App", is_first_party: false });
  });

  it("leaves native_social_login and sso on a first-party client untouched", () => {
    const body = {
      name: "My App",
      is_first_party: true,
      native_social_login: { apple: { enabled: false } },
      sso: true,
    };

    expect(stripThirdPartyUnsupportedFields(body, "test")).toEqual(body);
  });

  it("leaves native_social_login and sso untouched when is_first_party isn't set", () => {
    const body = {
      name: "My App",
      native_social_login: { apple: { enabled: false } },
      sso: true,
    };

    expect(stripThirdPartyUnsupportedFields(body, "test")).toEqual(body);
  });
});
