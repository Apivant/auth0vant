import { describe, expect, it } from "vitest";
import { buildCreateThemeRequest } from "./create-theme.js";

describe("buildCreateThemeRequest", () => {
  it("strips themeId, so a pulled/copied theme can be reused as a template", () => {
    const request = buildCreateThemeRequest({
      themeId: "should-never-be-sent",
      displayName: "My Theme",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ displayName: "My Theme" });
  });

  it("builds a POST to /branding/themes", () => {
    const request = buildCreateThemeRequest({ displayName: "My Theme" } as never);

    expect(request.method).toBe("POST");
    expect(request.path).toBe("/branding/themes");
  });
});
