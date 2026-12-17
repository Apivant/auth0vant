import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { renderLiquidFile, renderLiquidString } from "./liquidEngine.js";

describe("renderLiquidString", () => {
  it("renders Liquid source from an in-memory string", async () => {
    await expect(
      renderLiquidString("<p>{{ error }}: {{ error_description }}</p>", {
        error: "access_denied",
        error_description: "nope",
      })
    ).resolves.toBe("<p>access_denied: nope</p>");
  });

  it("renders a variable as empty when the data doesn't have it", async () => {
    await expect(renderLiquidString("<p>{{ missing }}</p>", {})).resolves.toBe("<p></p>");
  });
});

describe("renderLiquidFile", () => {
  let dir: string;

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("reads and renders a file from disk", async () => {
    dir = mkdtempSync(join(tmpdir(), "liquid-engine-test-"));
    writeFileSync(join(dir, "template.liquid"), "<p>{{ value }}</p>");

    await expect(
      renderLiquidFile(join(dir, "template.liquid"), { value: "hello" })
    ).resolves.toBe("<p>hello</p>");
  });
});
