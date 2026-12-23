import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readAllTenantEnvValues } from "auth0vant/packages/core/src/index.js";
import { stubMissingEnvValues } from "./pendingPlaceholders.js";

describe("stubMissingEnvValues", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("adds a blank entry for every name not already present", async () => {
    dir = await mkdtemp(join(tmpdir(), "pending-placeholders-test-"));

    const added = await stubMissingEnvValues(dir, ["FOO", "BAR"]);

    expect(added).toEqual(["BAR", "FOO"]);
    expect(await readAllTenantEnvValues(dir)).toEqual({ FOO: "", BAR: "" });
  });

  it("never overwrites a name that's already set", async () => {
    dir = await mkdtemp(join(tmpdir(), "pending-placeholders-test-"));
    await writeFile(join(dir, ".env"), "FOO=real-value\n");

    const added = await stubMissingEnvValues(dir, ["FOO", "BAR"]);

    expect(added).toEqual(["BAR"]);
    expect(await readAllTenantEnvValues(dir)).toEqual({ FOO: "real-value", BAR: "" });
  });

  it("never overwrites a name that's already present but blank", async () => {
    dir = await mkdtemp(join(tmpdir(), "pending-placeholders-test-"));
    await writeFile(join(dir, ".env"), "FOO=\n");

    const added = await stubMissingEnvValues(dir, ["FOO"]);

    expect(added).toEqual([]);
  });

  it("returns an empty array, and touches nothing, when given no names", async () => {
    dir = await mkdtemp(join(tmpdir(), "pending-placeholders-test-"));

    const added = await stubMissingEnvValues(dir, []);

    expect(added).toEqual([]);
  });
});
