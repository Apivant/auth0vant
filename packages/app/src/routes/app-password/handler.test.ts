import { describe, expect, it, vi } from "vitest";

import { handleAppPasswordPage, handleAppPasswordSubmit } from "./handler.js";

function makeReqRes(body: Record<string, string> = {}, query: Record<string, string> = {}) {
  const req = { body, query, session: {} as { appAuthenticated?: boolean } };
  const res = {
    status: vi.fn().mockReturnThis(),
    send: vi.fn(),
    redirect: vi.fn(),
  };
  return { req, res };
}

describe("handleAppPasswordPage", () => {
  it("renders the password form", () => {
    const { req, res } = makeReqRes();
    handleAppPasswordPage({ request: req as never, response: res as never });
    const html = res.send.mock.calls[0][0] as string;
    expect(html).toContain('name="password"');
  });

  it("carries a same-origin return_to through as a hidden field", () => {
    const { req, res } = makeReqRes({}, { return_to: "/static/protected/secret.txt" });
    handleAppPasswordPage({ request: req as never, response: res as never });
    const html = res.send.mock.calls[0][0] as string;
    expect(html).toContain(
      'name="return_to" value="/static/protected/secret.txt"'
    );
  });

  it("drops an off-site return_to", () => {
    const { req, res } = makeReqRes({}, { return_to: "https://evil.example.com" });
    handleAppPasswordPage({ request: req as never, response: res as never });
    const html = res.send.mock.calls[0][0] as string;
    expect(html).not.toContain("return_to");
  });
});

describe("handleAppPasswordSubmit", () => {
  it("marks the session authenticated and redirects on a correct password", () => {
    const { req, res } = makeReqRes({ password: "correct-horse" });
    handleAppPasswordSubmit({
      request: req as never,
      response: res as never,
      appPassword: "correct-horse",
    });
    expect(req.session.appAuthenticated).toBe(true);
    expect(res.redirect).toHaveBeenCalledWith("/");
  });

  it("rejects an incorrect password without touching the session", () => {
    const { req, res } = makeReqRes({ password: "wrong" });
    handleAppPasswordSubmit({
      request: req as never,
      response: res as never,
      appPassword: "correct-horse",
    });
    expect(req.session.appAuthenticated).toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.redirect).not.toHaveBeenCalled();
    const html = res.send.mock.calls[0][0] as string;
    expect(html).toContain("Incorrect password");
  });

  it("redirects back to a same-origin return_to on a correct password", () => {
    const { req, res } = makeReqRes({
      password: "correct-horse",
      return_to: "/static/protected/secret.txt",
    });
    handleAppPasswordSubmit({
      request: req as never,
      response: res as never,
      appPassword: "correct-horse",
    });
    expect(res.redirect).toHaveBeenCalledWith("/static/protected/secret.txt");
  });

  it("falls back to / when return_to is off-site", () => {
    const { req, res } = makeReqRes({
      password: "correct-horse",
      return_to: "https://evil.example.com",
    });
    handleAppPasswordSubmit({
      request: req as never,
      response: res as never,
      appPassword: "correct-horse",
    });
    expect(res.redirect).toHaveBeenCalledWith("/");
  });
});
