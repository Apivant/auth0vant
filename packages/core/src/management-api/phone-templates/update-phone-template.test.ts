import { describe, expect, it } from "vitest";
import { buildUpdatePhoneTemplateRequest } from "./update-phone-template.js";

describe("buildUpdatePhoneTemplateRequest", () => {
  it("strips read-only metadata and the immutable type field", () => {
    const request = buildUpdatePhoneTemplateRequest("pt_abc123", {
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
      // A pulled record's content carries "syntax" (a real create-time field), which
      // PartialPhoneTemplateContent (the SDK's own update type) has no room for at all - the
      // same reason a real call site casts the whole record through, not just this one field.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      disabled: false,
      content: { from: "+15551234567", body: { text: "Your code: {{ code }}" } },
    });
  });

  it("drops content.syntax - read-only once a template is created, no room for it in the update type at all", () => {
    const request = buildUpdatePhoneTemplateRequest("pt_abc123", {
      content: { syntax: "liquid", from: "+15551234567", body: { text: "Hi" } },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      content: { from: "+15551234567", body: { text: "Hi" } },
    });
  });

  it("drops content.from when blank rather than sending an empty string", () => {
    const request = buildUpdatePhoneTemplateRequest("pt_abc123", {
      content: { syntax: "liquid", from: "", body: { text: "Hi" } },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      content: { body: { text: "Hi" } },
    });
  });

  it("leaves a record with no content object alone", () => {
    const request = buildUpdatePhoneTemplateRequest("pt_abc123", { disabled: true });

    expect(request.body).toEqual({ disabled: true });
  });
});
