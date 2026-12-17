import { describe, expect, it } from "vitest";
import { buildUpdateThemeRequest } from "./update-theme.js";

describe("buildUpdateThemeRequest", () => {
  it("strips themeId, so a pulled record can be pushed back as-is", () => {
    const request = buildUpdateThemeRequest("th_abc123", {
      themeId: "th_abc123",
      displayName: "My Theme",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ displayName: "My Theme" });
  });

  it("builds a PATCH to /branding/themes/:themeId", () => {
    const request = buildUpdateThemeRequest("th_abc123", {
      displayName: "My Theme",
    } as never);

    expect(request.method).toBe("PATCH");
    expect(request.path).toBe("/branding/themes/th_abc123");
  });
});
