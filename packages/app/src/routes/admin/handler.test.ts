import { describe, expect, it, vi, beforeEach } from "vitest";

import { handleAdminPage, handleAdminSwitch } from "./handler.js";

function makeRes() {
  return {
    locals: {},
    status: vi.fn().mockReturnThis(),
    send: vi.fn(),
    redirect: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("handleAdminPage", () => {
  it("renders the tenant list with the current tenant selected", () => {
    const res = makeRes();
    handleAdminPage({
      response: res as never,
      tenantNames: ["tenant-a", "tenant-b"],
      currentTenantName: "tenant-b",
    });

    const html = res.send.mock.calls[0][0] as string;
    expect(html).toContain("tenant-a");
    expect(html).toContain(`<option value="tenant-b" selected>`);
  });
});

describe("handleAdminSwitch", () => {
  it("activates a known tenant and redirects to the homepage", async () => {
    const res = makeRes();
    const activateTenant = vi.fn().mockResolvedValue(undefined);
    const req = { body: { tenant: "tenant-a" } };

    await handleAdminSwitch({
      request: req as never,
      response: res as never,
      tenantNames: ["tenant-a", "tenant-b"],
      currentTenantName: undefined,
      activateTenant,
    });

    expect(activateTenant).toHaveBeenCalledWith("tenant-a");
    expect(res.redirect).toHaveBeenCalledWith("/");
  });

  it("rejects an unknown tenant with a 400 and does not activate it", async () => {
    const res = makeRes();
    const activateTenant = vi.fn();
    const req = { body: { tenant: "not-a-real-tenant" } };

    await handleAdminSwitch({
      request: req as never,
      response: res as never,
      tenantNames: ["tenant-a", "tenant-b"],
      currentTenantName: undefined,
      activateTenant,
    });

    expect(activateTenant).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it("rejects a missing tenant field", async () => {
    const res = makeRes();
    const activateTenant = vi.fn();
    const req = { body: {} };

    await handleAdminSwitch({
      request: req as never,
      response: res as never,
      tenantNames: ["tenant-a"],
      currentTenantName: undefined,
      activateTenant,
    });

    expect(activateTenant).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
