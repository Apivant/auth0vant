import { describe, expect, it } from "vitest";

import { findEntityDefinition } from "./entityRegistry.js";
import { baseFileNameFromWatchEvent } from "./watchEventFileName.js";

const clients = findEntityDefinition("clients")!;
const actions = findEntityDefinition("actions")!;
const brandingUlp = findEntityDefinition("branding-ulp")!;
const promptsPartials = findEntityDefinition("prompts-partials")!;

describe("baseFileNameFromWatchEvent", () => {
  it("reads a flat entity's base file name from its .json file", () => {
    expect(baseFileNameFromWatchEvent(clients, "My App.json")).toBe("My App");
  });

  it("ignores a flat entity event for a non-.json file", () => {
    expect(baseFileNameFromWatchEvent(clients, "My App.txt")).toBeUndefined();
  });

  it("reads a codeField entity's base file name from its nested metadata.json", () => {
    expect(baseFileNameFromWatchEvent(actions, "post-login/metadata.json")).toBe(
      "post-login"
    );
  });

  it("reads a codeField entity's base file name from its nested code.js sidecar", () => {
    expect(baseFileNameFromWatchEvent(actions, "post-login/code.js")).toBe("post-login");
  });

  it("ignores a codeField entity event for an unrelated nested file", () => {
    expect(baseFileNameFromWatchEvent(actions, "post-login/notes.txt")).toBeUndefined();
  });

  it("ignores a codeField entity event at the top level (not yet in a record's own directory)", () => {
    expect(baseFileNameFromWatchEvent(actions, "post-login")).toBeUndefined();
  });

  it("ignores a codeField entity event nested more than one directory deep", () => {
    expect(
      baseFileNameFromWatchEvent(actions, "post-login/extra/metadata.json")
    ).toBeUndefined();
  });

  it("reads a singleton codeField entity's base file name from its flat <baseFileName>.json, with no subdirectory", () => {
    expect(baseFileNameFromWatchEvent(brandingUlp, "template.json")).toBe("template");
  });

  it("reads a singleton codeField entity's base file name from its sidecar, sitting flat too", () => {
    expect(baseFileNameFromWatchEvent(brandingUlp, "body.liquid")).toBe("template");
  });

  it("ignores a singleton codeField entity event for a file that isn't its own sidecar name, even with a matching extension", () => {
    expect(baseFileNameFromWatchEvent(brandingUlp, "other.liquid")).toBeUndefined();
  });

  it("ignores a singleton codeField entity event nested in a subdirectory - it's never one level deep", () => {
    expect(
      baseFileNameFromWatchEvent(brandingUlp, "template/body.liquid")
    ).toBeUndefined();
  });

  it("reads a nestedCodeFields entity's base file name from its metadata.json", () => {
    expect(baseFileNameFromWatchEvent(promptsPartials, "login/metadata.json")).toBe(
      "login"
    );
  });

  it("reads a nestedCodeFields entity's base file name from a sidecar nested arbitrarily deep", () => {
    expect(
      baseFileNameFromWatchEvent(promptsPartials, "login/login/form-content-end.liquid")
    ).toBe("login");
  });

  it("ignores a nestedCodeFields entity event for a file with the wrong extension", () => {
    expect(
      baseFileNameFromWatchEvent(promptsPartials, "login/login/form-content-end.txt")
    ).toBeUndefined();
  });

  it("ignores a nestedCodeFields entity event at the top level (not yet in a record's own directory)", () => {
    expect(baseFileNameFromWatchEvent(promptsPartials, "login")).toBeUndefined();
  });
});
