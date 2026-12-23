import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { handleCustomDomain } from "./customDomains.js";

function fakePrompts(domainAnswer: string, confirmed = false): PromptSession {
  return {
    text: vi.fn().mockResolvedValue(domainAnswer),
    confirm: vi.fn().mockResolvedValue(confirmed),
  } as unknown as PromptSession;
}

const entity = findEntityDefinition("custom-domains")!;

describe("handleCustomDomain", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes a basic auth0_managed_certs record for the given domain", async () => {
    dir = await mkdtemp(join(tmpdir(), "custom-domain-generate-"));

    const created = await handleCustomDomain(dir, fakePrompts("login.example.com"));

    expect(await readEntityRecord(dir, entity, "login.example.com")).toEqual({
      domain: "login.example.com",
      type: "auth0_managed_certs",
    });
    expect(created).toEqual([{ entity, baseFileName: "login.example.com" }]);
  });

  it("rejects an empty domain", async () => {
    dir = await mkdtemp(join(tmpdir(), "custom-domain-generate-"));

    await expect(handleCustomDomain(dir, fakePrompts(""))).rejects.toThrow(
      "A domain name is required."
    );
  });

  it("prompts before overwriting, and leaves existing content alone when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "custom-domain-generate-"));
    await mkdir(join(dir, "custom-domains"), { recursive: true });
    await writeFile(
      join(dir, "custom-domains", "login.example.com.json"),
      JSON.stringify({
        domain: "login.example.com",
        type: "auth0_managed_certs",
        custom_domain_id: "cd_abc123",
      })
    );

    const prompts = fakePrompts("login.example.com", false);
    const created = await handleCustomDomain(dir, prompts);

    expect(prompts.confirm).toHaveBeenCalledWith(
      '"custom-domains/login.example.com.json" already exists - overwrite?'
    );
    expect(
      (await readEntityRecord(dir, entity, "login.example.com")).custom_domain_id
    ).toBe("cd_abc123");
    expect(created).toEqual([]);
  });

  it("overwrites existing content when confirmed", async () => {
    dir = await mkdtemp(join(tmpdir(), "custom-domain-generate-"));
    await mkdir(join(dir, "custom-domains"), { recursive: true });
    await writeFile(
      join(dir, "custom-domains", "login.example.com.json"),
      JSON.stringify({
        domain: "login.example.com",
        type: "auth0_managed_certs",
        custom_domain_id: "cd_abc123",
      })
    );

    await handleCustomDomain(dir, fakePrompts("login.example.com", true));

    expect(await readEntityRecord(dir, entity, "login.example.com")).toEqual({
      domain: "login.example.com",
      type: "auth0_managed_certs",
    });
  });
});
