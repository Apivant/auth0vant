import { describe, expect, it } from "vitest";
import { buildCreatePhoneTemplateRequest } from "./create-phone-template.js";

describe("buildCreatePhoneTemplateRequest", () => {
  it("strips read-only metadata a pulled/copied record would carry", () => {
    const request = buildCreatePhoneTemplateRequest({
      id: "pt_abc123",
      channel: "phone",
      customizable: true,
      tenant: "my-tenant",
      type: "otp_verify",
      disabled: false,
      content: {
        syntax: "liquid",
        from: "+15551234567",
        body: { text: "Your code: {{ code }}" },
      },
    });

    expect(request.body).toEqual({
      type: "otp_verify",
      disabled: false,
      content: {
        syntax: "liquid",
        from: "+15551234567",
        body: { text: "Your code: {{ code }}" },
      },
    });
  });

  it("drops content.from when blank rather than sending an empty string", () => {
    const request = buildCreatePhoneTemplateRequest({
      type: "otp_verify",
      content: { syntax: "liquid", from: "", body: { text: "Your code: {{ code }}" } },
    });

    expect(request.body).toEqual({
      type: "otp_verify",
      content: { syntax: "liquid", body: { text: "Your code: {{ code }}" } },
    });
  });

  it("leaves a record with no content object alone", () => {
    const request = buildCreatePhoneTemplateRequest({
      type: "otp_verify",
      disabled: true,
    });

    expect(request.body).toEqual({ type: "otp_verify", disabled: true });
  });
});
