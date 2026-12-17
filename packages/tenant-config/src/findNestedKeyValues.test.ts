import { describe, expect, it } from "vitest";
import { findNestedKeyValues, replaceNestedKeyValues } from "./findNestedKeyValues.js";

describe("findNestedKeyValues", () => {
  it("finds a top-level match", () => {
    expect(findNestedKeyValues({ connection_id: "con_1" }, "connection_id")).toEqual([
      "con_1",
    ]);
  });

  it("finds matches nested inside objects and arrays, at any depth", () => {
    const flow = {
      name: "My Flow",
      actions: [
        { id: "a1", params: { connection_id: "con_1" } },
        { id: "a2", nested: { deeper: { connection_id: "con_2" } } },
      ],
    };

    expect(findNestedKeyValues(flow, "connection_id")).toEqual(["con_1", "con_2"]);
  });

  it("returns an empty array when the key never appears", () => {
    expect(
      findNestedKeyValues({ name: "My Flow", actions: [] }, "connection_id")
    ).toEqual([]);
  });

  it("handles null/undefined/primitive values without throwing", () => {
    expect(findNestedKeyValues(null, "connection_id")).toEqual([]);
    expect(findNestedKeyValues(undefined, "connection_id")).toEqual([]);
    expect(findNestedKeyValues("a string", "connection_id")).toEqual([]);
    expect(findNestedKeyValues(42, "connection_id")).toEqual([]);
  });
});

describe("replaceNestedKeyValues", () => {
  it("replaces a top-level match", () => {
    expect(
      replaceNestedKeyValues(
        { connection_id: "Auth0 Forms Connector" },
        "connection_id",
        new Map([["Auth0 Forms Connector", "con_real123"]])
      )
    ).toEqual({ connection_id: "con_real123" });
  });

  it("replaces matches nested inside objects and arrays, at any depth", () => {
    const flow = {
      name: "My Flow",
      actions: [
        { id: "a1", params: { connection_id: "Auth0 Forms Connector" } },
        { id: "a2", nested: { deeper: { connection_id: "Slack Connector" } } },
      ],
    };
    const replacements = new Map([
      ["Auth0 Forms Connector", "con_1"],
      ["Slack Connector", "con_2"],
    ]);

    expect(replaceNestedKeyValues(flow, "connection_id", replacements)).toEqual({
      name: "My Flow",
      actions: [
        { id: "a1", params: { connection_id: "con_1" } },
        { id: "a2", nested: { deeper: { connection_id: "con_2" } } },
      ],
    });
  });

  it("leaves a matching key untouched when its value has no entry in replacements", () => {
    expect(
      replaceNestedKeyValues(
        { connection_id: "Unknown Connector" },
        "connection_id",
        new Map([["Auth0 Forms Connector", "con_1"]])
      )
    ).toEqual({ connection_id: "Unknown Connector" });
  });

  it("leaves every other field untouched", () => {
    const flow = { name: "My Flow", connection_id: "Auth0 Forms Connector" };

    expect(
      replaceNestedKeyValues(
        flow,
        "connection_id",
        new Map([["Auth0 Forms Connector", "con_1"]])
      )
    ).toEqual({ name: "My Flow", connection_id: "con_1" });
  });

  it("handles null/undefined/primitive values without throwing", () => {
    const replacements = new Map([["a", "b"]]);
    expect(replaceNestedKeyValues(null, "connection_id", replacements)).toBeNull();
    expect(
      replaceNestedKeyValues(undefined, "connection_id", replacements)
    ).toBeUndefined();
    expect(replaceNestedKeyValues("a string", "connection_id", replacements)).toBe(
      "a string"
    );
    expect(replaceNestedKeyValues(42, "connection_id", replacements)).toBe(42);
  });

  it("replaces every occurrence of a `null` placeholder (the generate-time flow convention)", () => {
    const flow = {
      name: "My Flow",
      actions: [
        { id: "a1", params: { connection_id: null } },
        { id: "a2", nested: { deeper: { connection_id: null } } },
      ],
    };

    expect(
      replaceNestedKeyValues(flow, "connection_id", new Map([[null, "con_real123"]]))
    ).toEqual({
      name: "My Flow",
      actions: [
        { id: "a1", params: { connection_id: "con_real123" } },
        { id: "a2", nested: { deeper: { connection_id: "con_real123" } } },
      ],
    });
  });
});
