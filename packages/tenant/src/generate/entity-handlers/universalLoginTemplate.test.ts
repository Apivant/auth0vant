import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PromptSession, SelectOption } from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { handleUniversalLoginTemplate } from "./universalLoginTemplate.js";

function selectByLabel(wantedLabel: string) {
  return async <T>(_message: string, options: SelectOption<T>[]): Promise<T> => {
    const found = options.find((option) => option.label === wantedLabel);
    if (!found) {
      throw new Error(
        `No option labeled "${wantedLabel}" among: ${options.map((o) => o.label).join(", ")}`
      );
    }
    return found.value;
  };
}

function fakePrompts(choiceLabel: string, confirmed = false): PromptSession {
  return {
    select: vi.fn().mockImplementationOnce(selectByLabel(choiceLabel)),
    confirm: vi.fn().mockResolvedValue(confirmed),
  } as unknown as PromptSession;
}

const entity = findEntityDefinition("branding-ulp")!;

describe("handleUniversalLoginTemplate", () => {
  let dir: string;
  let templatesDir: string | undefined;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
    if (templatesDir) await rm(templatesDir, { recursive: true, force: true });
    templatesDir = undefined;
  });

  it("writes the bundled Starter content with no templates dir at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "ulp-template-generate-"));

    const created = await handleUniversalLoginTemplate(
      dir,
      undefined,
      [],
      fakePrompts("Starter")
    );

    const record = await readEntityRecord(dir, entity, "template");
    expect(record.body).toContain("auth0:widget");
    expect(record.body).toContain("auth0:head");
    // "branding-ulp" has no create() - never offered for import.
    expect(created).toEqual([]);
  });

  it("writes the bundled Blank content - just the two required placeholders, no debug script", async () => {
    dir = await mkdtemp(join(tmpdir(), "ulp-template-generate-"));

    await handleUniversalLoginTemplate(dir, undefined, [], fakePrompts("Blank"));

    const record = await readEntityRecord(dir, entity, "template");
    expect(record.body).toContain("auth0:widget");
    expect(record.body).toContain("auth0:head");
    expect(record.body).not.toContain("console.log");
  });

  it("offers Blank and Starter as two separate choices, not deduped against each other", async () => {
    dir = await mkdtemp(join(tmpdir(), "ulp-template-generate-"));
    const select = vi.fn().mockImplementationOnce(selectByLabel("Starter"));
    const prompts = { select, confirm: vi.fn() } as unknown as PromptSession;

    await handleUniversalLoginTemplate(dir, undefined, [], prompts);

    const [, options] = select.mock.calls[0]!;
    expect((options as SelectOption<unknown>[]).map((o) => o.label)).toEqual([
      "Blank",
      "Starter",
    ]);
  });

  it("offers an external template and reads its content via its own universal_login.json pointer", async () => {
    dir = await mkdtemp(join(tmpdir(), "ulp-template-generate-"));
    templatesDir = await mkdtemp(join(tmpdir(), "ulp-template-templates-"));
    const externalDir = join(templatesDir, "ULP Template > Dev panel");
    await mkdir(externalDir, { recursive: true });
    await writeFile(
      join(externalDir, "universal_login.json"),
      JSON.stringify({ template: "universal_login", body: "./universal_login.liquid" })
    );
    await writeFile(
      join(externalDir, "universal_login.liquid"),
      "<!doctype html>{{ dev panel }}"
    );

    await handleUniversalLoginTemplate(
      dir,
      templatesDir,
      ["ULP Template > Dev panel"],
      fakePrompts("Dev panel")
    );

    expect(await readEntityRecord(dir, entity, "template")).toEqual({
      body: "<!doctype html>{{ dev panel }}",
    });
  });

  it("a same-labeled external template overrides the built-in Starter", async () => {
    dir = await mkdtemp(join(tmpdir(), "ulp-template-generate-"));
    templatesDir = await mkdtemp(join(tmpdir(), "ulp-template-templates-"));
    const externalDir = join(templatesDir, "ULP Template > Starter");
    await mkdir(externalDir, { recursive: true });
    await writeFile(
      join(externalDir, "universal_login.json"),
      JSON.stringify({ template: "universal_login", body: "./universal_login.liquid" })
    );
    await writeFile(join(externalDir, "universal_login.liquid"), "{{ custom starter }}");

    await handleUniversalLoginTemplate(
      dir,
      templatesDir,
      ["ULP Template > Starter"],
      fakePrompts("Starter")
    );

    expect(await readEntityRecord(dir, entity, "template")).toEqual({
      body: "{{ custom starter }}",
    });
  });

  it("prompts before overwriting, and leaves existing content alone when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "ulp-template-generate-"));
    await mkdir(join(dir, "branding-ulp"), { recursive: true });
    await writeFile(
      join(dir, "branding-ulp", "template.json"),
      JSON.stringify({ body: "./branding-ulp/body.liquid" })
    );
    await writeFile(join(dir, "branding-ulp", "body.liquid"), "{{ keep me }}");

    const prompts = fakePrompts("Starter", false);
    await handleUniversalLoginTemplate(dir, undefined, [], prompts);

    expect(prompts.confirm).toHaveBeenCalledWith(
      '"branding-ulp/body.liquid" already has content - overwrite?'
    );
    expect(await readEntityRecord(dir, entity, "template")).toEqual({
      body: "{{ keep me }}",
    });
  });

  it("overwrites existing content when confirmed", async () => {
    dir = await mkdtemp(join(tmpdir(), "ulp-template-generate-"));
    await mkdir(join(dir, "branding-ulp"), { recursive: true });
    await writeFile(
      join(dir, "branding-ulp", "template.json"),
      JSON.stringify({ body: "./branding-ulp/body.liquid" })
    );
    await writeFile(join(dir, "branding-ulp", "body.liquid"), "{{ old }}");

    await handleUniversalLoginTemplate(dir, undefined, [], fakePrompts("Starter", true));

    const record = await readEntityRecord(dir, entity, "template");
    expect(record.body).toContain("auth0:widget");
  });
});
