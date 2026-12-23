import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { resolveWatchTargets, targetsFromFiles } from "./watchTargets.js";

const tenantsRoot = "/project/tenants";

function fakePrompts(): PromptSession {
  return { select: vi.fn() } as unknown as PromptSession;
}

describe("targetsFromFiles", () => {
  it("resolves a single file to its entity with just that file name", () => {
    const targets = targetsFromFiles(tenantsRoot, [
      "/project/tenants/my-tenant/clients/My App.json",
    ]);

    expect(targets).toHaveLength(1);
    expect(targets[0].entity.name).toBe("clients");
    expect(targets[0].fileNames).toEqual(new Set(["My App"]));
  });

  it("merges several files under the same entity into one target", () => {
    const targets = targetsFromFiles(tenantsRoot, [
      "/project/tenants/my-tenant/clients/App One.json",
      "/project/tenants/my-tenant/clients/App Two.json",
    ]);

    expect(targets).toHaveLength(1);
    expect(targets[0].fileNames).toEqual(new Set(["App One", "App Two"]));
  });

  it("throws for an unknown entity directory", () => {
    expect(() =>
      targetsFromFiles(tenantsRoot, [
        "/project/tenants/my-tenant/not-an-entity/Thing.json",
      ])
    ).toThrow(/Unknown entity/);
  });
});

describe("resolveWatchTargets", () => {
  it("throws when both --file and --entity are given", async () => {
    await expect(
      resolveWatchTargets(
        tenantsRoot,
        "/project/tenants/my-tenant",
        {
          file: ["/project/tenants/my-tenant/clients/App.json"],
          entity: ["clients"],
        },
        fakePrompts()
      )
    ).rejects.toThrow(/Pass only one of --file, --entity, or --all/);
  });

  it("throws when --all is combined with --entity", async () => {
    await expect(
      resolveWatchTargets(
        tenantsRoot,
        "/project/tenants/my-tenant",
        { entity: ["clients"], all: true },
        fakePrompts()
      )
    ).rejects.toThrow(/Pass only one of --file, --entity, or --all/);
  });

  it("resolves --entity names directly without prompting", async () => {
    const prompts = fakePrompts();
    const targets = await resolveWatchTargets(
      tenantsRoot,
      "/project/tenants/my-tenant",
      { entity: ["clients"] },
      prompts
    );

    expect(targets).toEqual([{ entity: expect.objectContaining({ name: "clients" }) }]);
    expect(prompts.select).not.toHaveBeenCalled();
  });

  it("throws for an unknown --entity name", async () => {
    await expect(
      resolveWatchTargets(
        tenantsRoot,
        "/project/tenants/my-tenant",
        { entity: ["not-an-entity"] },
        fakePrompts()
      )
    ).rejects.toThrow(/Unknown entity/);
  });

  describe("--all", () => {
    let dir: string;

    afterEach(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it("resolves every entity type that already has a local directory, without prompting", async () => {
      dir = await mkdtemp(join(tmpdir(), "watch-targets-test-"));
      await mkdir(join(dir, "clients"), { recursive: true });
      await mkdir(join(dir, "actions"), { recursive: true });

      const prompts = fakePrompts();
      const targets = await resolveWatchTargets(tenantsRoot, dir, { all: true }, prompts);

      expect(targets.map((t) => t.entity.name).sort()).toEqual(["actions", "clients"]);
      expect(prompts.select).not.toHaveBeenCalled();
    });

    it("throws when nothing is local yet", async () => {
      dir = await mkdtemp(join(tmpdir(), "watch-targets-test-"));

      await expect(
        resolveWatchTargets(tenantsRoot, dir, { all: true }, fakePrompts())
      ).rejects.toThrow(/Nothing local to watch/);
    });
  });
});
