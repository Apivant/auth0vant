import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    // Only stub the browser script read - renderLiquidFile also uses readFileSync
    // to load the real .liquid template, which must still come from disk.
    readFileSync: vi.fn((path: Parameters<typeof actual.readFileSync>[0], ...rest) =>
      typeof path === "string" && path.endsWith(".liquid")
        ? actual.readFileSync(path, ...rest)
        : "/* spaLogin script */"
    ),
  };
});

vi.mock("../../readTenantConfig.js", () => ({
  readTenantConfig: vi.fn(() => ({
    tenantDomain: "example.auth0.com",
    loginDomain: "example.auth0.com",
    customDomains: [],
    friendlyName: "Test Tenant",
  })),
}));

vi.mock("../../buildAuthorizeUrl.js", () => ({
  buildAuthorizeUrl: vi.fn(() => ({
    url: "https://example.auth0.com/authorize?client_id=abc123",
    state: "encoded-state",
    codeVerifier: "verifier-abc",
    codeChallenge: "challenge-xyz",
    scope: "openid profile email offline_access",
    audience: "https://api.example.com/",
  })),
}));

import { handleLoginRedirect } from "./handler.js";
import { buildAuthorizeUrl } from "../../buildAuthorizeUrl.js";
import type { Auth0Client } from "../../types.js";

const frontendClient: Auth0Client = {
  client_id: "abc123",
  name: "My SPA",
  app_type: "spa",
  grant_types: ["authorization_code"],
  token_endpoint_auth_method: "none",
  callbacks: ["http://localhost:3000/callback/abc123"],
  allowed_logout_urls: [],
  web_origins: [],
};

const backendClient: Auth0Client = {
  ...frontendClient,
  client_id: "web456",
  name: "My Web App",
  app_type: "regular_web",
  token_endpoint_auth_method: "client_secret_post",
};

const backendEnv = { CLIENT_ID_web456_SECRET: "a-secret" };

function makeReqRes(client: Auth0Client, query: Record<string, string> = {}) {
  const session = {
    oauthState: undefined as string | undefined,
    pkceVerifier: undefined as string | undefined,
  };
  const req = { query, session };
  const res = {
    locals: {
      client,
      tenantDataDir: "/tenant",
      baseUrl: "http://localhost:3000",
      auth0Domain: "example.auth0.com",
    },
    send: vi.fn(),
    redirect: vi.fn(),
  };
  return { req, res, session };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("handleLoginRedirect", () => {
  describe("frontend login", () => {
    it("sends an HTML page instead of redirecting", async () => {
      const { req, res } = makeReqRes(frontendClient);
      await handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: {},
      });
      expect(res.send).toHaveBeenCalled();
      expect(res.redirect).not.toHaveBeenCalled();
    });

    it("embeds domain, clientId, and PKCE values in the page config", async () => {
      const { req, res } = makeReqRes(frontendClient);
      await handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: {},
      });
      const html = res.send.mock.calls[0][0] as string;
      expect(html).toContain("spa-login-config");
      expect(html).toContain("example.auth0.com");
      expect(html).toContain("abc123");
      expect(html).toContain("encoded-state");
      expect(html).toContain("verifier-abc");
      expect(html).toContain("challenge-xyz");
    });

    it("embeds the computed scope in the page config", async () => {
      const { req, res } = makeReqRes(frontendClient);
      await handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: {},
      });
      const html = res.send.mock.calls[0][0] as string;
      expect(html).toContain("openid profile email offline_access");
    });

    it("embeds the computed audience in the page config", async () => {
      const { req, res } = makeReqRes(frontendClient);
      await handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: {},
      });
      const html = res.send.mock.calls[0][0] as string;
      expect(html).toContain("https://api.example.com/");
    });

    it("inlines the spaLogin script", async () => {
      const { req, res } = makeReqRes(frontendClient);
      await handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: {},
      });
      const html = res.send.mock.calls[0][0] as string;
      expect(html).toContain("/* spaLogin script */");
    });

    it("does not write to the session", async () => {
      const { req, res, session } = makeReqRes(frontendClient);
      await handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: {},
      });
      expect(session.oauthState).toBeUndefined();
      expect(session.pkceVerifier).toBeUndefined();
    });
  });

  describe("backend login", () => {
    it("redirects to the authorize URL", () => {
      const { req, res } = makeReqRes(backendClient);
      handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: backendEnv,
      });
      expect(res.redirect).toHaveBeenCalledWith(
        "https://example.auth0.com/authorize?client_id=abc123"
      );
      expect(res.send).not.toHaveBeenCalled();
    });

    it("stores state and verifier in the session", () => {
      const { req, res, session } = makeReqRes(backendClient);
      handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: backendEnv,
      });
      expect(session.oauthState).toBe("encoded-state");
      expect(session.pkceVerifier).toBe("verifier-abc");
    });

    it("forwards an incoming session_transfer_token to buildAuthorizeUrl", () => {
      const { req, res } = makeReqRes(backendClient, {
        session_transfer_token: "stt-abc",
      });
      handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: backendEnv,
      });
      expect(buildAuthorizeUrl).toHaveBeenCalledWith(
        backendClient,
        "example.auth0.com",
        "http://localhost:3000",
        expect.objectContaining({
          extraParams: expect.objectContaining({ session_transfer_token: "stt-abc" }),
        })
      );
    });

    it("forwards an incoming organization alongside the session_transfer_token", () => {
      const { req, res } = makeReqRes(backendClient, {
        session_transfer_token: "stt-abc",
        organization: "org_123",
      });
      handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: backendEnv,
      });
      expect(buildAuthorizeUrl).toHaveBeenCalledWith(
        backendClient,
        "example.auth0.com",
        "http://localhost:3000",
        expect.objectContaining({
          extraParams: expect.objectContaining({
            session_transfer_token: "stt-abc",
            organization: "org_123",
          }),
        })
      );
    });

    it("omits extraParams when there is no session_transfer_token or extra_params", () => {
      const { req, res } = makeReqRes(backendClient);
      handleLoginRedirect({
        request: req as never,
        response: res as never,
        env: backendEnv,
      });
      expect(buildAuthorizeUrl).toHaveBeenCalledWith(
        backendClient,
        "example.auth0.com",
        "http://localhost:3000",
        expect.objectContaining({ extraParams: undefined })
      );
    });
  });
});
