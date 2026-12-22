import { describe, expect, it, vi } from "vitest";

import { handleAppPasswordPage, handleAppPasswordSubmit } from "./handler.js";

function makeReqRes(body: Record<string, string> = {}) {
  const req = { body, session: {} as { appAuthenticated?: boolean } };
  const res = {
    status: vi.fn().mockReturnThis(),
    send: vi.fn(),
    redirect: vi.fn(),
  };
  return { req, res };
}

describe("handleAppPasswordPage", () => {
  it("renders the password form", () => {
    const { res } = makeReqRes();
    handleAppPasswordPage({ response: res as never });
    const html = res.send.mock.calls[0][0] as string;
    expect(html).toContain('name="password"');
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
});
