import { describe, expect, it } from "vitest";

import { normalizeTenantTag } from "./tenantTag.js";

describe("normalizeTenantTag", () => {
  it.each([
    ["dev", "dev"],
    ["stage", "stage"],
    ["prod", "prod"],
    ["development", "dev"],
    ["staging", "stage"],
    ["production", "prod"],
  ])("maps %s to %s", (input, expected) => {
    expect(normalizeTenantTag(input)).toBe(expected);
  });

  it.each(["", "qa", "Production", "DEV"])(
    "returns undefined for an unrecognized value %j",
    (input) => {
      expect(normalizeTenantTag(input)).toBeUndefined();
    }
  );
});
