import { describe, expect, it } from "vitest";
import { buildUpdateSettingsRequest } from "./update-settings.js";

describe("buildUpdateSettingsRequest", () => {
  it("strips sandbox_versions_available - read-only, not accepted on write", () => {
    const request = buildUpdateSettingsRequest({
      sandbox_version: "22",
      // @ts-expect-error - read-only field, not part of UpdateSettingsParams, but a pulled
      // settings record has it and might get reused as a write body unmodified
      sandbox_versions_available: ["18", "20", "22"],
    });

    expect(request.body).toEqual({ sandbox_version: "22" });
  });

  it("passes session/idle lifetime fields through unchanged, in minutes", () => {
    const request = buildUpdateSettingsRequest({
      session_lifetime_in_minutes: 525600,
      idle_session_lifetime_in_minutes: 2,
    });

    expect(request.body).toEqual({
      session_lifetime_in_minutes: 525600,
      idle_session_lifetime_in_minutes: 2,
    });
  });

  it("strips flags Auth0 doesn't accept on write, keeping the allowed ones", () => {
    const request = buildUpdateSettingsRequest({
      flags: {
        enable_sso: true,
        disable_impersonation: true,
        allow_changing_enable_sso: true,
      },
    });

    expect(request.body).toEqual({ flags: { enable_sso: true } });
  });

  it("builds a PATCH to /tenants/settings", () => {
    const request = buildUpdateSettingsRequest({ friendly_name: "Apivant" });

    expect(request.method).toBe("PATCH");
    expect(request.path).toBe("/tenants/settings");
  });
});
