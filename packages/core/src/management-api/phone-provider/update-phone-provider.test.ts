import { describe, expect, it } from "vitest";
import { buildUpdatePhoneProviderRequest } from "./update-phone-provider.js";

describe("buildUpdatePhoneProviderRequest", () => {
  it("strips read-only metadata but keeps name (mutable on update, unlike phone-templates' type)", () => {
    const request = buildUpdatePhoneProviderRequest("pp_abc123", {
      id: "pp_abc123",
      tenant: "my-tenant",
      channel: "phone",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
      name: "twilio",
      disabled: true,
      credentials: { auth_token: "real-token" },
    });

    expect(request.body).toEqual({
      name: "twilio",
      disabled: true,
      credentials: { auth_token: "real-token" },
    });
  });

  it("leaves a record with no credentials field at all alone", () => {
    const request = buildUpdatePhoneProviderRequest("pp_abc123", { disabled: true });

    expect(request.body).toEqual({ disabled: true });
  });
});
