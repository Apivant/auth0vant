import { describe, expect, it } from "vitest";
import { buildUpdateUniversalLoginTemplateRequest } from "./update-universal-login-template.js";

describe("buildUpdateUniversalLoginTemplateRequest", () => {
  it("builds a PUT to /branding/templates/universal-login with the body under 'template'", () => {
    const request = buildUpdateUniversalLoginTemplateRequest({
      body: "<!DOCTYPE html>...",
    });

    expect(request.method).toBe("PUT");
    expect(request.path).toBe("/branding/templates/universal-login");
    expect(request.body).toEqual({ template: "<!DOCTYPE html>..." });
  });
});
