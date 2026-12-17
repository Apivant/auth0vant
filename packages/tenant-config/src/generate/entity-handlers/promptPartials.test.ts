import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  PromptSession,
  SelectOption,
} from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { handlePromptPartial } from "./promptPartials.js";

// Resolves by matching the wanted label against whatever options the handler actually offered,
// rather than returning a fixed value regardless of what's passed in - this also doubles as an
// assertion that the label was really offered.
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

function fakePrompts(
  screenLabel: string,
  choiceLabel: string,
  confirmed = false
): PromptSession {
  const select = vi
    .fn()
    .mockImplementationOnce(selectByLabel(screenLabel))
    .mockImplementationOnce(selectByLabel(choiceLabel));
  return {
    select,
    confirm: vi.fn().mockResolvedValue(confirmed),
  } as unknown as PromptSession;
}

const entity = findEntityDefinition("prompts-partials")!;

describe("handlePromptPartial", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("creates an empty file for a built-in insertion point, with no templates dir at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompt-partials-generate-"));

    const created = await handlePromptPartial(
      dir,
      undefined,
      [],
      fakePrompts("Login", "Form content end")
    );

    expect(await readEntityRecord(dir, entity, "login")).toEqual({
      id: "login",
      login: { "form-content-end": "" },
    });
    // "prompts-partials" has no create() - never offered for import.
    expect(created).toEqual([]);
  });

  it("merges a new insertion point into an existing record without disturbing the others", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompt-partials-generate-"));
    await mkdir(join(dir, "prompts-partials", "login", "login"), { recursive: true });
    await writeFile(
      join(dir, "prompts-partials", "login", "metadata.json"),
      JSON.stringify({ id: "login" })
    );
    await writeFile(
      join(dir, "prompts-partials", "login", "login", "form-content-start.liquid"),
      "{{ existing }}"
    );

    await handlePromptPartial(
      dir,
      undefined,
      [],
      fakePrompts("Login", "Form content end")
    );

    expect(await readEntityRecord(dir, entity, "login")).toEqual({
      id: "login",
      login: {
        "form-content-start": "{{ existing }}",
        "form-content-end": "",
      },
    });
  });

  it("prompts before overwriting, and leaves existing content alone when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompt-partials-generate-"));
    await mkdir(join(dir, "prompts-partials", "login", "login"), { recursive: true });
    await writeFile(
      join(dir, "prompts-partials", "login", "metadata.json"),
      JSON.stringify({ id: "login" })
    );
    await writeFile(
      join(dir, "prompts-partials", "login", "login", "form-content-end.liquid"),
      "{{ keep me }}"
    );

    const prompts = fakePrompts("Login", "Form content end", false);
    await handlePromptPartial(dir, undefined, [], prompts);

    expect(prompts.confirm).toHaveBeenCalledWith(
      '"prompts-partials/login/login/form-content-end.liquid" already has content - overwrite?'
    );
    expect(await readEntityRecord(dir, entity, "login")).toEqual({
      id: "login",
      login: { "form-content-end": "{{ keep me }}" },
    });
  });

  it("overwrites existing content when confirmed", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompt-partials-generate-"));
    await mkdir(join(dir, "prompts-partials", "login", "login"), { recursive: true });
    await writeFile(
      join(dir, "prompts-partials", "login", "metadata.json"),
      JSON.stringify({ id: "login" })
    );
    await writeFile(
      join(dir, "prompts-partials", "login", "login", "form-content-end.liquid"),
      "{{ old }}"
    );

    await handlePromptPartial(
      dir,
      undefined,
      [],
      fakePrompts("Login", "Form content end", true)
    );

    expect(await readEntityRecord(dir, entity, "login")).toEqual({
      id: "login",
      login: { "form-content-end": "" },
    });
  });

  it("copies every .liquid file from a matching external bundle, keyed by its own basename", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompt-partials-generate-"));
    const templatesDir = await mkdtemp(join(tmpdir(), "prompt-partials-templates-"));
    const bundleDir = join(templatesDir, "Partial > Signup > Required fields");
    await mkdir(bundleDir, { recursive: true });
    await writeFile(join(bundleDir, "form-content-end.liquid"), "{{ required fields }}");

    await handlePromptPartial(
      dir,
      templatesDir,
      ["Partial > Signup > Required fields"],
      fakePrompts("Signup", "Required fields")
    );

    expect(await readEntityRecord(dir, entity, "signup")).toEqual({
      id: "signup",
      signup: { "form-content-end": "{{ required fields }}" },
    });

    await rm(templatesDir, { recursive: true, force: true });
  });

  it("hides the built-in insertion point a same-named external bundle collides with", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompt-partials-generate-"));
    const templatesDir = await mkdtemp(join(tmpdir(), "prompt-partials-templates-"));
    const bundleDir = join(templatesDir, "Partial > Login > Form content end");
    await mkdir(bundleDir, { recursive: true });
    await writeFile(join(bundleDir, "form-content-end.liquid"), "{{ custom }}");

    await handlePromptPartial(
      dir,
      templatesDir,
      ["Partial > Login > Form content end"],
      fakePrompts("Login", "Form content end")
    );

    // Only the external version was offered under that label - it's the one that got written.
    expect(await readEntityRecord(dir, entity, "login")).toEqual({
      id: "login",
      login: { "form-content-end": "{{ custom }}" },
    });

    await rm(templatesDir, { recursive: true, force: true });
  });
});
