import { describe, expect, it } from "vitest";
import {
  ACTION_EXPORT_EXCLUDED_FIELDS,
  stripActionModuleReferenceIds,
} from "./exportFields.js";

describe("ACTION_EXPORT_EXCLUDED_FIELDS", () => {
  it("excludes current_version and deployed_version - there's no live secret value to strip here", () => {
    expect(ACTION_EXPORT_EXCLUDED_FIELDS).toEqual([
      "current_version",
      "deployed_version",
    ]);
  });
});

describe("stripActionModuleReferenceIds", () => {
  it("drops module_id/module_version_id from every entry, keeping module_name/module_version_number", () => {
    const result = stripActionModuleReferenceIds([
      {
        module_id: "mod1",
        module_name: "ara-utils",
        module_version_id: "ver2",
        module_version_number: 2,
      },
    ]);

    expect(result).toEqual([{ module_name: "ara-utils", module_version_number: 2 }]);
  });

  it("returns undefined when there's no modules array at all", () => {
    expect(stripActionModuleReferenceIds(undefined)).toBeUndefined();
    expect(stripActionModuleReferenceIds("not-an-array")).toBeUndefined();
  });

  it("leaves a non-object entry alone rather than throwing", () => {
    expect(stripActionModuleReferenceIds([null, "oops"])).toEqual([null, "oops"]);
  });
});
