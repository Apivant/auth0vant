import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { REPO_ROOT } from "./getRepoRoot.js";

// Purely directory-depth math (see getRepoRoot.ts's own comment) - fragile to any future move of
// this file, and broke silently once already (fixed when this file moved from
// packages/init/src/ into packages/tenant-config/src/init/, one level deeper, with no test to
// catch it). Asserts against the real repo root's own package.json instead of just "a directory
// exists", so a wrong depth (resolving to some other real directory) still fails.
describe("REPO_ROOT", () => {
  it("resolves to the real monorepo root, not some other directory", async () => {
    const packageJson = JSON.parse(
      await readFile(join(REPO_ROOT, "package.json"), "utf-8")
    ) as { name?: string };
    expect(packageJson.name).toBe("auth0vant");
  });

  it("is the directory bin/demo.ts lives in", async () => {
    await expect(
      readFile(join(REPO_ROOT, "bin", "demo.ts"), "utf-8")
    ).resolves.toBeDefined();
  });
});
