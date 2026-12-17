import { describe, expect, it } from "vitest";
import { findReportDefinition, reportMenuLabel, REPORT_REGISTRY } from "./registry.js";

describe("REPORT_REGISTRY", () => {
  it("gives every report a unique name", () => {
    const names = REPORT_REGISTRY.map((report) => report.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("findReportDefinition", () => {
  it("finds a report by its name", () => {
    expect(findReportDefinition("clients")).toEqual({
      name: "clients",
      displayName: "Clients",
      description: "names, descriptions, client IDs, and application types",
      hasFileOutput: true,
    });
  });

  it("returns undefined for an unknown name", () => {
    expect(findReportDefinition("nope")).toBeUndefined();
  });
});

describe("reportMenuLabel", () => {
  it("joins displayName and description", () => {
    const report = findReportDefinition("tenants");
    expect(report).toBeDefined();
    expect(reportMenuLabel(report!)).toBe(
      "Tenants - local tenants' name, type, domain, and management token readiness"
    );
  });
});
