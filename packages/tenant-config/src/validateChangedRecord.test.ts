import { describe, expect, it } from "vitest";

import { filterWarningFindings } from "./validateChangedRecord.js";
import type { Finding } from "./validate/utils/types.js";

function finding(level: Finding["level"]): Finding {
  return { code: "test_code", level, entityName: "Test", message: "test message" };
}

describe("filterWarningFindings", () => {
  it("keeps a critical finding", () => {
    expect(filterWarningFindings([finding("critical")])).toEqual([finding("critical")]);
  });

  it("keeps an important finding", () => {
    expect(filterWarningFindings([finding("important")])).toEqual([finding("important")]);
  });

  it("drops recommended and informational findings", () => {
    expect(
      filterWarningFindings([finding("recommended"), finding("informational")])
    ).toEqual([]);
  });

  it("keeps only the critical/important findings out of a mixed list", () => {
    const mixed = [
      finding("recommended"),
      finding("critical"),
      finding("informational"),
      finding("important"),
    ];
    expect(filterWarningFindings(mixed)).toEqual([
      finding("critical"),
      finding("important"),
    ]);
  });

  it("returns an empty array for an empty list", () => {
    expect(filterWarningFindings([])).toEqual([]);
  });
});
