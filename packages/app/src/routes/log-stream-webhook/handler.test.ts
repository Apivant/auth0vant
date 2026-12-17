import { beforeEach, describe, expect, it, vi } from "vitest";

const files: Record<string, string> = {};

vi.mock("node:fs", () => ({
  readdirSync: vi.fn((dir: string) => {
    if (dir === "./tenants") {
      return [
        { name: "tenant-a", isDirectory: () => true },
        { name: "tenant-b", isDirectory: () => true },
      ];
    }
    return [];
  }),
  existsSync: vi.fn((filePath: string) => filePath in files),
  readFileSync: vi.fn((filePath: string) => files[filePath] ?? ""),
}));

function makeReq(
  body: unknown,
  headers: Record<string, string> = {},
  params: Record<string, string> = {}
) {
  return {
    body,
    params,
    get: (name: string) => headers[name.toLowerCase()],
  };
}

function makeRes() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  delete process.env.LOG_STREAM_AUTH_TOKEN;
  for (const key of Object.keys(files)) delete files[key];
  files["/project/.auth0vant.json"] = JSON.stringify({
    slack_webhook_url: "https://hooks.slack.test/abc",
  });
  files["/project/tenants/tenant-a/.auth0vant.json"] = JSON.stringify({
    domain: "tenant-a.us.auth0.com",
  });
  files["/project/tenants/tenant-b/.auth0vant.json"] = JSON.stringify({
    domain: "tenant-b.us.auth0.com",
  });
});

describe("handleLogStreamWebhook", () => {
  it("errors when no Slack webhook URL is configured", async () => {
    files["/project/.auth0vant.json"] = JSON.stringify({});
    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq([]);
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    expect(res.status).toHaveBeenCalledWith(500);
  });

  it("rejects a mismatched authorization token", async () => {
    process.env.LOG_STREAM_AUTH_TOKEN = "expected-token";
    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq([], { authorization: "wrong-token" });
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it("rejects a body that's neither an array nor an object", async () => {
    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq("just a string");
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("rejects a null body", async () => {
    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq(null);
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("wraps a single log event object (JSONLINES-style delivery) into a one-element batch", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq({
      data: {
        type: "s",
        user_name: "jane@example.com",
        hostname: "tenant-a.us.auth0.com",
      },
    });
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.text.split("\n")).toHaveLength(1);
    expect(body.text).toContain("tenant-a");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ forwarded: 1 }));
  });

  it("forwards one line per event to Slack, tagged with the matching tenant", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq([
      {
        log_id: "1",
        data: {
          type: "s",
          user_name: "jane@example.com",
          hostname: "tenant-a.us.auth0.com",
          date: "2026-12-04T10:00:00.000Z",
        },
      },
      {
        log_id: "2",
        data: {
          type: "f",
          user_name: "bob@example.com",
          hostname: "tenant-b.us.auth0.com",
          date: "2026-12-04T10:05:00.000Z",
        },
      },
    ]);
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://hooks.slack.test/abc",
      expect.objectContaining({ method: "POST" })
    );
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    const lines = body.text.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("tenant-a");
    expect(lines[1]).toContain("tenant-b");
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("trusts the :tenantName route param over hostname matching when it names a real tenant", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const { handleLogStreamWebhook } = await import("./handler.js");

    // hostname points at tenant-a, but the route says tenant-b - the route wins.
    const req = makeReq(
      [{ data: { type: "s", hostname: "tenant-a.us.auth0.com" } }],
      {},
      { tenantName: "tenant-b" }
    );
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    // The tenant *label* follows the trusted route param - the log link (built independently,
    // straight from the event's own hostname) legitimately still points at tenant-a's real
    // dashboard, so it isn't checked here.
    expect(body.text).toContain("*tenant-b*");
    expect(body.text).not.toContain("*tenant-a*");
  });

  it("falls back to hostname matching when the :tenantName route param isn't a real tenant", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq(
      [{ data: { type: "s", hostname: "tenant-a.us.auth0.com" } }],
      {},
      { tenantName: "not-a-real-tenant" }
    );
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.text).toContain("tenant-a");
  });

  it("returns 502 when the Slack request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));

    const { handleLogStreamWebhook } = await import("./handler.js");

    const req = makeReq([{ data: { type: "s", hostname: "tenant-a.us.auth0.com" } }]);
    const res = makeRes();
    await handleLogStreamWebhook({
      request: req as never,
      response: res as never,
      projectRoot: "/project",
    });

    expect(res.status).toHaveBeenCalledWith(502);
  });
});
