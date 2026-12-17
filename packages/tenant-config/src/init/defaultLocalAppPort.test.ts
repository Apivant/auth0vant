import { describe, expect, it } from "vitest";
import { defaultLocalAppPort } from "./defaultLocalAppPort.js";

describe("defaultLocalAppPort", () => {
  it("spells out a tenant name's first 4 letters as phone-keypad digits", () => {
    expect(defaultLocalAppPort("acme")).toBe(2263);
    expect(defaultLocalAppPort("demo")).toBe(3366);
  });

  it("ignores letters past the first 4", () => {
    expect(defaultLocalAppPort("acmecorp")).toBe(defaultLocalAppPort("acme"));
  });

  it("is case-insensitive", () => {
    expect(defaultLocalAppPort("ACME")).toBe(2263);
  });

  it("skips digits, hyphens, and underscores when collecting letters", () => {
    expect(defaultLocalAppPort("a-c_m3e")).toBe(2263);
  });

  it("falls back to 2 for any missing letter when the name has fewer than 4", () => {
    expect(defaultLocalAppPort("ab")).toBe(2222);
    expect(defaultLocalAppPort("")).toBe(2222);
  });

  it("always produces a 4-digit, unprivileged port", () => {
    for (const name of ["acme", "a", "", "123-456", "zzzz"]) {
      const port = defaultLocalAppPort(name);
      expect(port).toBeGreaterThanOrEqual(2222);
      expect(port).toBeLessThanOrEqual(9999);
    }
  });
});
