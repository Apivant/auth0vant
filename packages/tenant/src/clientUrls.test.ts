import { describe, expect, it } from "vitest";
import type { Auth0Client } from "auth0vant/packages/app/src/types.js";

import {
  applyAppUrlsToClient,
  buildAppUrls,
  missingAppUrls,
  resolveBaseUrl,
} from "./clientUrls.js";

const clientFixture: Auth0Client = {
  client_id: "abc123",
  name: "Test App",
  app_type: "regular_web",
  grant_types: ["authorization_code"],
  token_endpoint_auth_method: "client_secret_post",
  callbacks: ["https://existing.com/callback"],
  allowed_logout_urls: ["https://existing.com"],
  web_origins: ["https://existing.com"],
};

describe("resolveBaseUrl", () => {
  it("uses APP_URL when set, ignoring localAppPort", () => {
    expect(resolveBaseUrl({ APP_URL: "https://myapp.onrender.com" }, 4000)).toBe(
      "https://myapp.onrender.com"
    );
  });

  it("strips trailing slash from APP_URL", () => {
    expect(resolveBaseUrl({ APP_URL: "https://myapp.onrender.com/" }, 4000)).toBe(
      "https://myapp.onrender.com"
    );
  });

  it("uses localAppPort when APP_URL is not set", () => {
    expect(resolveBaseUrl({}, 4000)).toBe("http://localhost:4000");
  });
});

describe("buildAppUrls", () => {
  it("builds correct callback, logout, and origin URLs", () => {
    const urls = buildAppUrls("http://localhost:3000", "abc123");
    expect(urls.callbackUrl).toBe("http://localhost:3000/callback/abc123");
    expect(urls.logoutUrl).toBe("http://localhost:3000");
    expect(urls.origin).toBe("http://localhost:3000");
  });
});

describe("applyAppUrlsToClient", () => {
  it("adds callback, logout, and origin URLs for an interactive client", () => {
    const updated = applyAppUrlsToClient(
      { ...clientFixture, app_type: "spa", web_origins: [] },
      "http://localhost:3000"
    );

    expect(updated.callbacks).toContain("http://localhost:3000/callback/abc123");
    expect(updated.allowed_logout_urls).toContain("http://localhost:3000");
    expect(updated.web_origins).toContain("http://localhost:3000");
  });

  it("leaves a non_interactive client untouched", () => {
    const nonInteractiveClient: Auth0Client = {
      ...clientFixture,
      app_type: "non_interactive",
      callbacks: [],
      allowed_logout_urls: [],
      web_origins: [],
    };

    const updated = applyAppUrlsToClient(nonInteractiveClient, "http://localhost:3000");

    expect(updated).toEqual(nonInteractiveClient);
  });

  it("leaves a client without a client_id untouched", () => {
    const { client_id: _client_id, ...clientWithoutId } = clientFixture;
    const updated = applyAppUrlsToClient(
      clientWithoutId as Auth0Client,
      "http://localhost:3000"
    );

    expect(updated).toEqual(clientWithoutId);
  });

  it("adds callback and origin URLs but never a logout URL for a third-party client", () => {
    const thirdPartyClient: Auth0Client = {
      ...clientFixture,
      app_type: "spa",
      is_first_party: false,
      allowed_logout_urls: [],
      web_origins: [],
    };

    const updated = applyAppUrlsToClient(thirdPartyClient, "http://localhost:3000");

    expect(updated.callbacks).toContain("http://localhost:3000/callback/abc123");
    expect(updated.web_origins).toContain("http://localhost:3000");
    expect(updated.allowed_logout_urls).toEqual([]);
  });
});

describe("missingAppUrls", () => {
  it("reports the callback and logout URLs when neither is present", () => {
    const missing = missingAppUrls(clientFixture, "http://localhost:3000");

    expect(missing).toEqual([
      "callback http://localhost:3000/callback/abc123",
      "logout URL http://localhost:3000",
    ]);
  });

  it("reports nothing once every URL is present", () => {
    const client: Auth0Client = {
      ...clientFixture,
      callbacks: ["http://localhost:3000/callback/abc123"],
      allowed_logout_urls: ["http://localhost:3000"],
    };

    expect(missingAppUrls(client, "http://localhost:3000")).toEqual([]);
  });

  it("doesn't report web_origins for regular_web clients", () => {
    const client: Auth0Client = {
      ...clientFixture,
      callbacks: ["http://localhost:3000/callback/abc123"],
      allowed_logout_urls: ["http://localhost:3000"],
      web_origins: [],
    };

    expect(missingAppUrls(client, "http://localhost:3000")).toEqual([]);
  });

  it("reports a missing web_origins for spa clients", () => {
    const client: Auth0Client = {
      ...clientFixture,
      app_type: "spa",
      callbacks: ["http://localhost:3000/callback/abc123"],
      allowed_logout_urls: ["http://localhost:3000"],
      web_origins: [],
    };

    expect(missingAppUrls(client, "http://localhost:3000")).toEqual([
      "web origin http://localhost:3000",
    ]);
  });

  it("reports nothing for non_interactive clients", () => {
    const client: Auth0Client = {
      ...clientFixture,
      app_type: "non_interactive",
      callbacks: [],
      allowed_logout_urls: [],
      web_origins: [],
    };

    expect(missingAppUrls(client, "http://localhost:3000")).toEqual([]);
  });

  it("reports nothing for a client without a client_id", () => {
    const { client_id: _client_id, ...clientWithoutId } = clientFixture;

    expect(
      missingAppUrls(clientWithoutId as Auth0Client, "http://localhost:3000")
    ).toEqual([]);
  });

  it("never reports a missing logout URL for a third-party client", () => {
    const thirdPartyClient: Auth0Client = {
      ...clientFixture,
      is_first_party: false,
      callbacks: ["http://localhost:3000/callback/abc123"],
      allowed_logout_urls: [],
    };

    expect(missingAppUrls(thirdPartyClient, "http://localhost:3000")).toEqual([]);
  });
});
