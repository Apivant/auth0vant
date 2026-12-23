import { describe, expect, it } from "vitest";
import type { Auth0Client } from "auth0vant/packages/app/src/types.js";

import { applyAppUrlsFix } from "./appUrls.js";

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

describe("applyAppUrlsFix", () => {
  it("reports changed and adds the dev URL when it's missing", () => {
    const { updated, changed } = applyAppUrlsFix(clientFixture, "http://localhost:3000");

    expect(changed).toBe(true);
    expect(updated.callbacks).toContain("http://localhost:3000/callback/abc123");
    expect(updated.allowed_logout_urls).toContain("http://localhost:3000");
  });

  it("also adds the deployed URL when given one", () => {
    const { updated, changed } = applyAppUrlsFix(
      clientFixture,
      "http://localhost:3000",
      "https://my-demo.onrender.com"
    );

    expect(changed).toBe(true);
    expect(updated.callbacks).toContain("http://localhost:3000/callback/abc123");
    expect(updated.callbacks).toContain("https://my-demo.onrender.com/callback/abc123");
    expect(updated.allowed_logout_urls).toContain("https://my-demo.onrender.com");
  });

  it("reports unchanged once every URL is already present", () => {
    const client: Auth0Client = {
      ...clientFixture,
      callbacks: [
        ...clientFixture.callbacks,
        "http://localhost:3000/callback/abc123",
        "https://my-demo.onrender.com/callback/abc123",
      ],
      allowed_logout_urls: [
        ...clientFixture.allowed_logout_urls,
        "http://localhost:3000",
        "https://my-demo.onrender.com",
      ],
    };

    const { updated, changed } = applyAppUrlsFix(
      client,
      "http://localhost:3000",
      "https://my-demo.onrender.com"
    );

    expect(changed).toBe(false);
    expect(updated).toEqual(client);
  });

  it("leaves a non_interactive client untouched and unchanged", () => {
    const client: Auth0Client = {
      ...clientFixture,
      app_type: "non_interactive",
      callbacks: [],
      allowed_logout_urls: [],
      web_origins: [],
    };

    const { updated, changed } = applyAppUrlsFix(
      client,
      "http://localhost:3000",
      "https://my-demo.onrender.com"
    );

    expect(changed).toBe(false);
    expect(updated).toEqual(client);
  });

  it("leaves a client without a client_id untouched and unchanged", () => {
    const { client_id: _client_id, ...clientWithoutId } = clientFixture;

    const { updated, changed } = applyAppUrlsFix(
      clientWithoutId as Auth0Client,
      "http://localhost:3000",
      "https://my-demo.onrender.com"
    );

    expect(changed).toBe(false);
    expect(updated).toEqual(clientWithoutId);
  });
});
