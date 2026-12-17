import { describe, expect, it } from "vitest";
import { buildListActionModuleVersionsRequest } from "./list-action-module-versions.js";

describe("buildListActionModuleVersionsRequest", () => {
  it("builds a GET against the module's own versions path", () => {
    const request = buildListActionModuleVersionsRequest("mod1");

    expect(request).toEqual({
      method: "GET",
      path: "/actions/modules/mod1/versions",
      query: undefined,
    });
  });

  it("passes pagination params through as the query", () => {
    const request = buildListActionModuleVersionsRequest("mod1", {
      page: 2,
      per_page: 10,
    });

    expect(request.query).toEqual({ page: 2, per_page: 10 });
  });

  it("encodes the module id into the path", () => {
    const request = buildListActionModuleVersionsRequest("mod/1");

    expect(request.path).toBe("/actions/modules/mod%2F1/versions");
  });
});
