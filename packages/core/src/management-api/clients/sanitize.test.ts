import { describe, expect, it } from "vitest";

import {
  stripClientCredentialsForPublicClients,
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
  it("strips native_social_login, sso, async_approval_notification_channels, and addons from a third-party client (is_first_party: false)", () => {
    const body = stripThirdPartyUnsupportedFields(
      {
        name: "My App",
        is_first_party: false,
        native_social_login: { apple: { enabled: false } },
        sso: true,
        async_approval_notification_channels: ["email"],
        addons: { samlp: {} },
      },
      "test"
    );

    expect(body).toEqual({ name: "My App", is_first_party: false });
  });

  it("leaves those fields on a first-party client untouched", () => {
    const body = {
      name: "My App",
      is_first_party: true,
      native_social_login: { apple: { enabled: false } },
      sso: true,
      async_approval_notification_channels: ["email"],
      addons: { samlp: {} },
    };

    expect(stripThirdPartyUnsupportedFields(body, "test")).toEqual(body);
  });

  it("leaves those fields untouched when is_first_party isn't set", () => {
    const body = {
      name: "My App",
      native_social_login: { apple: { enabled: false } },
      sso: true,
      async_approval_notification_channels: ["email"],
      addons: { samlp: {} },
    };

    expect(stripThirdPartyUnsupportedFields(body, "test")).toEqual(body);
  });
});

describe("stripClientCredentialsForPublicClients", () => {
  it("strips client_credentials when token_endpoint_auth_method is explicitly none", () => {
    const body = stripClientCredentialsForPublicClients(
      {
        name: "My App",
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token", "client_credentials"],
      },
      "test"
    );

    expect(body).toEqual({
      name: "My App",
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
    });
  });

  it("strips client_credentials for a spa with no explicit auth method (Auth0 defaults it to none)", () => {
    const body = stripClientCredentialsForPublicClients(
      {
        name: "My App",
        app_type: "spa",
        grant_types: ["authorization_code", "refresh_token", "client_credentials"],
      },
      "test"
    );

    expect(body.grant_types).toEqual(["authorization_code", "refresh_token"]);
  });

  it("strips client_credentials for a native app with no explicit auth method", () => {
    const body = stripClientCredentialsForPublicClients(
      {
        name: "My App",
        app_type: "native",
        grant_types: ["authorization_code", "client_credentials"],
      },
      "test"
    );

    expect(body.grant_types).toEqual(["authorization_code"]);
  });

  it("leaves grant_types untouched for a confidential client (explicit client_secret_post)", () => {
    const body = {
      name: "My App",
      app_type: "spa",
      token_endpoint_auth_method: "client_secret_post",
      grant_types: ["authorization_code", "client_credentials"],
    };

    expect(stripClientCredentialsForPublicClients(body, "test")).toEqual(body);
  });

  it("leaves grant_types untouched for a regular_web client with no explicit auth method", () => {
    const body = {
      name: "My App",
      app_type: "regular_web",
      grant_types: ["authorization_code", "client_credentials"],
    };

    expect(stripClientCredentialsForPublicClients(body, "test")).toEqual(body);
  });

  it("leaves a public client without client_credentials untouched", () => {
    const body = {
      name: "My App",
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
    };

    expect(stripClientCredentialsForPublicClients(body, "test")).toEqual(body);
  });
});
