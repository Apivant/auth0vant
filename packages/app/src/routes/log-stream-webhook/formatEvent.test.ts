import { describe, expect, it } from "vitest";

import { formatLogEventLine } from "./formatEvent.js";

describe("formatLogEventLine", () => {
  it("formats a known success event with a green pill", () => {
    const line = formatLogEventLine(
      {
        log_id: "90020261204000000000000000000001",
        data: {
          type: "s",
          user_name: "jane@example.com",
          date: "2026-12-04T10:00:00.000Z",
        },
      },
      "tenant-a"
    );
    expect(line).toBe("🟢 *tenant-a* ⋅ Success Login ⋅ jane@example.com ⋅ 10:00:00Z");
  });

  it("formats a known failure event with a red pill", () => {
    const line = formatLogEventLine({ data: { type: "f" } }, "tenant-a");
    expect(line.startsWith("🔴 ")).toBe(true);
  });

  it("formats a warning-bucketed event (e.g. a blocked account) with a yellow pill", () => {
    const line = formatLogEventLine({ data: { type: "limit_wc" } }, "tenant-a");
    expect(line.startsWith("🟡 ")).toBe(true);
  });

  it("uses a neutral pill for an unmapped event type", () => {
    const line = formatLogEventLine({ data: { type: "zzz" } }, "tenant-a");
    expect(line.startsWith("⚪ ")).toBe(true);
    expect(line).toContain("zzz");
  });

  it("falls back to the user_id when no user_name is present", () => {
    const line = formatLogEventLine(
      { data: { type: "f", user_id: "auth0|123" } },
      "tenant-a"
    );
    expect(line).toContain("auth0|123");
  });

  it("falls back to the client_name when no user is present", () => {
    const line = formatLogEventLine(
      { data: { type: "sapi", client_name: "My M2M App" } },
      "tenant-a"
    );
    expect(line).toContain("My M2M App");
  });

  it("omits the time segment when no date is given", () => {
    const line = formatLogEventLine({ data: { type: "s" } }, "tenant-a");
    expect(line).toBe("🟢 *tenant-a* ⋅ Success Login ⋅ -");
  });

  it("treats a missing data object as an event with no known fields", () => {
    const line = formatLogEventLine({ log_id: "abc" }, "tenant-a");
    expect(line).toBe("⚪ *tenant-a* ⋅ unknown ⋅ -");
  });

  it("appends a 'View log' link (with the log_id) for a prod- environment on a real auth0.com domain", () => {
    const line = formatLogEventLine(
      {
        log_id: "90020261204000000000000000000001",
        data: {
          type: "s",
          hostname: "my-tenant.us.auth0.com",
          environment_name: "prod-us",
        },
      },
      "tenant-a"
    );
    expect(line).toContain(
      "<https://manage.auth0.com/dashboard/us/my-tenant/logs/90020261204000000000000000000001|View log>"
    );
  });

  it("appends a 'View log' link for a non-prod environment on an auth0app.com domain", () => {
    const line = formatLogEventLine(
      {
        log_id: "abc123",
        data: {
          type: "s",
          hostname: "discounttire-dev.discounttire.auth0app.com",
          environment_name: "discounttire",
        },
      },
      "tenant-a"
    );
    expect(line).toContain(
      "<https://manage.discounttire.auth0app.com/dashboard/pi/discounttire-dev/logs/abc123|View log>"
    );
  });

  it("omits the link when there's no environment_name to resolve a dashboard flavor from", () => {
    const line = formatLogEventLine(
      { log_id: "abc123", data: { type: "s", hostname: "login.example.com" } },
      "tenant-a"
    );
    expect(line).not.toContain("manage.");
    expect(line).not.toContain("View log");
  });

  it("omits the link when there's no log_id even if the dashboard URL resolves", () => {
    const line = formatLogEventLine(
      {
        data: {
          type: "s",
          hostname: "my-tenant.us.auth0.com",
          environment_name: "prod-us",
        },
      },
      "tenant-a"
    );
    expect(line).not.toContain("View log");
  });
});
