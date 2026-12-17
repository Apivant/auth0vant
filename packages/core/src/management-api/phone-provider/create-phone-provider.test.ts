import { describe, expect, it } from "vitest";
import { buildCreatePhoneProviderRequest } from "./create-phone-provider.js";

describe("buildCreatePhoneProviderRequest", () => {
  it("strips read-only metadata a pulled/copied record would carry", () => {
    const request = buildCreatePhoneProviderRequest({
      id: "pp_abc123",
      tenant: "my-tenant",
      channel: "phone",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
      name: "twilio",
      disabled: false,
      credentials: { auth_token: "real-token" },
      configuration: { sid: "AC123", delivery_methods: ["text"] },
    });

    expect(request.body).toEqual({
      name: "twilio",
      disabled: false,
      credentials: { auth_token: "real-token" },
      configuration: { sid: "AC123", delivery_methods: ["text"] },
    });
  });

  it("leaves a custom provider's empty credentials object alone - a legitimate complete value, not something missing", () => {
    const request = buildCreatePhoneProviderRequest({
      name: "custom",
      credentials: {},
      configuration: { delivery_methods: ["text", "voice"] },
    });

    expect(request.body).toEqual({
      name: "custom",
      credentials: {},
      configuration: { delivery_methods: ["text", "voice"] },
    });
  });
});
