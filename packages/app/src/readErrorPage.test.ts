import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { readErrorPage } from "./readErrorPage.js";

const testDir = "./test-tenant-readerrorpage";

beforeEach(() => mkdirSync(join(testDir, "pages"), { recursive: true }));
afterEach(() => rmSync(testDir, { recursive: true, force: true }));

describe("readErrorPage", () => {
  it("returns {} when the pages directory does not exist", () => {
    rmSync(join(testDir, "pages"), { recursive: true });
    expect(readErrorPage(testDir)).toEqual({});
  });

  it("returns {} when error-page.json does not exist", () => {
    expect(readErrorPage(testDir)).toEqual({});
  });

  it("returns the parsed metadata when only error-page.json exists (URL mode)", () => {
    writeFileSync(
      join(testDir, "pages", "error-page.json"),
      JSON.stringify({
        show_log_link: true,
        url: "https://my-demo.onrender.com/error-page",
      })
    );

    expect(readErrorPage(testDir)).toEqual({
      show_log_link: true,
      url: "https://my-demo.onrender.com/error-page",
    });
  });

  it("layers in error-page.liquid when present (liquid mode)", () => {
    writeFileSync(
      join(testDir, "pages", "error-page.json"),
      JSON.stringify({ show_log_link: true })
    );
    writeFileSync(join(testDir, "pages", "error-page.liquid"), "<p>{{ error }}</p>");

    expect(readErrorPage(testDir)).toEqual({
      show_log_link: true,
      html: "<p>{{ error }}</p>",
    });
  });

  it("returns {} when error-page.json is not valid JSON", () => {
    writeFileSync(join(testDir, "pages", "error-page.json"), "{not valid json");
    expect(readErrorPage(testDir)).toEqual({});
  });
});
