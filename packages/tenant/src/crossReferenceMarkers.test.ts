import { describe, expect, it } from "vitest";
import {
  buildCrossReferenceMarker,
  findCrossReferences,
  resolveCrossReferenceMarkers,
} from "./crossReferenceMarkers.js";

describe("buildCrossReferenceMarker", () => {
  it("wraps the entity name and match value in the $$...$$ sentinel", () => {
    expect(buildCrossReferenceMarker("forms", "My Form")).toBe("$$forms:My Form$$");
  });
});

describe("findCrossReferences", () => {
  it("finds a marker in a plain string field", () => {
    expect(findCrossReferences({ flow_id: "$$flows:Send Email$$" })).toEqual([
      { refEntityName: "flows", matchValue: "Send Email" },
    ]);
  });

  it("finds a marker embedded inside a larger string, like an Action's code", () => {
    const code = 'api.prompt.render("$$forms:Email Verification with OTP$$");';
    expect(findCrossReferences({ code })).toEqual([
      { refEntityName: "forms", matchValue: "Email Verification with OTP" },
    ]);
  });

  it("finds markers nested inside arrays and objects", () => {
    const record = {
      nodes: [
        { config: { flow_id: "$$flows:A$$" } },
        { config: { flow_id: "$$flows:B$$" } },
      ],
    };
    expect(findCrossReferences(record)).toEqual([
      { refEntityName: "flows", matchValue: "A" },
      { refEntityName: "flows", matchValue: "B" },
    ]);
  });

  it("returns a marker's match value as-is even when it contains a colon", () => {
    const record = { audience: "$$resource-servers:https://api.example.com/$$" };
    expect(findCrossReferences(record)).toEqual([
      { refEntityName: "resource-servers", matchValue: "https://api.example.com/" },
    ]);
  });

  it("deduplicates the same marker found more than once", () => {
    const record = { a: "$$flows:X$$", b: "$$flows:X$$" };
    expect(findCrossReferences(record)).toEqual([
      { refEntityName: "flows", matchValue: "X" },
    ]);
  });

  it("returns nothing for a record with no marker", () => {
    expect(findCrossReferences({ name: "plain record", flow_id: "real-id-123" })).toEqual(
      []
    );
  });
});

describe("resolveCrossReferenceMarkers", () => {
  it("returns the record unchanged, with no calls, when nothing matches", async () => {
    const record = { name: "plain" };
    const resolveOne = async () => {
      throw new Error("should not be called");
    };
    await expect(resolveCrossReferenceMarkers(record, resolveOne)).resolves.toBe(record);
  });

  it("replaces a marker in a plain field with the resolved value", async () => {
    const record = { flow_id: "$$flows:Send Email$$" };
    const result = await resolveCrossReferenceMarkers(record, async () => "flow-real-id");
    expect(result).toEqual({ flow_id: "flow-real-id" });
  });

  it("replaces a marker embedded inside a larger code string", async () => {
    const record = { code: 'api.prompt.render("$$forms:My Form$$");' };
    const result = await resolveCrossReferenceMarkers(record, async () => "form-real-id");
    expect(result).toEqual({ code: 'api.prompt.render("form-real-id");' });
  });

  it("resolves each distinct marker once and substitutes every occurrence", async () => {
    const record = { a: "$$flows:X$$", b: "$$flows:X$$", c: "$$flows:Y$$" };
    let calls = 0;
    const result = await resolveCrossReferenceMarkers(record, async ({ matchValue }) => {
      calls += 1;
      return `resolved-${matchValue}`;
    });
    expect(calls).toBe(2);
    expect(result).toEqual({ a: "resolved-X", b: "resolved-X", c: "resolved-Y" });
  });
});
