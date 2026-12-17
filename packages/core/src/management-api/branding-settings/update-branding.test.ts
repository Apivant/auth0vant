import { describe, expect, it } from "vitest";
import { buildUpdateBrandingRequest } from "./update-branding.js";

describe("buildUpdateBrandingRequest", () => {
  it("builds a PATCH to /branding, passing the body through unchanged", () => {
    const request = buildUpdateBrandingRequest({
      colors: { primary: "#FF0000" },
      logo_url: "https://example.com/logo.png",
    });

    expect(request.method).toBe("PATCH");
    expect(request.path).toBe("/branding");
    expect(request.body).toEqual({
      colors: { primary: "#FF0000" },
      logo_url: "https://example.com/logo.png",
    });
  });
});
