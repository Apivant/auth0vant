import { describe, expect, it } from "vitest";
import { buildDashboardUrl, buildDashboardUrlFromLogEvent } from "./buildDashboardUrl.js";

describe("buildDashboardUrl", () => {
  it("builds a CIC demo platform URL", () => {
    expect(buildDashboardUrl("mycompany.cic-demo-platform.auth0app.com")).toBe(
      "https://manage.cic-demo-platform.auth0app.com/dashboard/pi/mycompany"
    );
  });

  it("treats the second segment of a *.auth0app.com domain as dynamic, not fixed to cic-demo-platform", () => {
    expect(buildDashboardUrl("discounttire-dev.discounttire.auth0app.com")).toBe(
      "https://manage.discounttire.auth0app.com/dashboard/pi/discounttire-dev"
    );
  });

  it("builds an auth0.com URL with region", () => {
    expect(buildDashboardUrl("mycompany.us.auth0.com")).toBe(
      "https://manage.auth0.com/dashboard/us/mycompany"
    );
  });

  it("returns empty string for unrecognized domain", () => {
    expect(buildDashboardUrl("custom-domain.example.com")).toBe("");
  });
});

describe("buildDashboardUrlFromLogEvent", () => {
  it("builds a manage.auth0.com URL when environment_name starts with prod- and hostname is a real auth0.com domain", () => {
    expect(buildDashboardUrlFromLogEvent("mycompany.us.auth0.com", "prod-us")).toBe(
      "https://manage.auth0.com/dashboard/us/mycompany"
    );
  });

  it("returns empty string for a prod- environment whose hostname isn't a recognized auth0.com domain", () => {
    expect(buildDashboardUrlFromLogEvent("login.example.com", "prod-us")).toBe("");
  });

  it("splices environment_name itself into the auth0app.com host for a non-prod environment", () => {
    expect(
      buildDashboardUrlFromLogEvent(
        "discounttire-dev.discounttire.auth0app.com",
        "discounttire"
      )
    ).toBe("https://manage.discounttire.auth0app.com/dashboard/pi/discounttire-dev");
  });

  it("uses environment_name over whatever the hostname's own second segment says", () => {
    // hostname's own second segment ("some-other-env") is deliberately ignored - environment_name
    // is the authoritative source for the dynamic part in the non-prod case.
    expect(
      buildDashboardUrlFromLogEvent(
        "discounttire-dev.some-other-env.auth0app.com",
        "discounttire"
      )
    ).toBe("https://manage.discounttire.auth0app.com/dashboard/pi/discounttire-dev");
  });

  it("returns empty string when hostname is missing", () => {
    expect(buildDashboardUrlFromLogEvent(undefined, "discounttire")).toBe("");
  });

  it("returns empty string when environment_name is missing", () => {
    expect(
      buildDashboardUrlFromLogEvent(
        "discounttire-dev.discounttire.auth0app.com",
        undefined
      )
    ).toBe("");
  });
});
