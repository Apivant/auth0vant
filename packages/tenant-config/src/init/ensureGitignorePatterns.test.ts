import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureGitignorePatterns } from "./ensureGitignorePatterns.js";

describe("ensureGitignorePatterns", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("creates a .gitignore with the required patterns when none exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "init-test-"));

    await expect(ensureGitignorePatterns(dir)).resolves.toBe("created");

    const content = await readFile(join(dir, ".gitignore"), "utf-8");
    expect(content).toContain("node_modules");
    expect(content).toContain("tenants/*/.env");
    expect(content).toContain("tenants/*/.management-token.json");
  });

  it("reports the file as already covering everything, untouched, when it already has every pattern", async () => {
    dir = await mkdtemp(join(tmpdir(), "init-test-"));
    const original = "node_modules\ntenants/*/.env\ntenants/*/.management-token.json\n";
    await writeFile(join(dir, ".gitignore"), original);

    await expect(ensureGitignorePatterns(dir)).resolves.toBe("exists");

    await expect(readFile(join(dir, ".gitignore"), "utf-8")).resolves.toBe(original);
  });

  it("appends only the missing patterns to an existing .gitignore, leaving the rest alone", async () => {
    dir = await mkdtemp(join(tmpdir(), "init-test-"));
    await writeFile(join(dir, ".gitignore"), "node_modules\ndist\n");

    await expect(ensureGitignorePatterns(dir)).resolves.toBe("updated");

    const content = await readFile(join(dir, ".gitignore"), "utf-8");
    expect(content).toContain("node_modules\ndist");
    expect(content).toContain("tenants/*/.env");
    expect(content).toContain("tenants/*/.management-token.json");
    // Not duplicated - node_modules was already there.
    expect(content.match(/^node_modules$/gm)).toHaveLength(1);
  });

  it("adds a trailing newline before appending when the existing file doesn't end with one", async () => {
    dir = await mkdtemp(join(tmpdir(), "init-test-"));
    await writeFile(join(dir, ".gitignore"), "node_modules");

    await ensureGitignorePatterns(dir);

    const content = await readFile(join(dir, ".gitignore"), "utf-8");
    expect(content).not.toContain("node_modulestenants");
    expect(content).toContain("node_modules\n");
  });

  it("doesn't re-add a pattern that's present with different surrounding whitespace", async () => {
    dir = await mkdtemp(join(tmpdir(), "init-test-"));
    await writeFile(join(dir, ".gitignore"), "  node_modules  \ntenants/*/.env\n");

    await ensureGitignorePatterns(dir);

    const content = await readFile(join(dir, ".gitignore"), "utf-8");
    expect(content.match(/node_modules/g)).toHaveLength(1);
  });
});
