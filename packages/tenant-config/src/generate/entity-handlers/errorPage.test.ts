import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  PromptSession,
  SelectOption,
} from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { handleErrorPage } from "./errorPage.js";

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

function fakePrompts(modeLabel: string, confirmed = false): PromptSession {
  return {
    select: vi.fn().mockImplementationOnce(selectByLabel(modeLabel)),
    confirm: vi.fn().mockResolvedValue(confirmed),
  } as unknown as PromptSession;
}

const HTML_LABEL = "Liquid/HTML template (stored locally, Auth0 renders it)";
const URL_LABEL = "Redirect URL (this project's own /error-page route)";

const entity = findEntityDefinition("pages")!;

describe("handleErrorPage", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes the bundled starter HTML and show_log_link when HTML mode is chosen", async () => {
    dir = await mkdtemp(join(tmpdir(), "error-page-generate-"));

    const created = await handleErrorPage(dir, fakePrompts(HTML_LABEL));

    const record = await readEntityRecord(dir, entity, "error-page");
    expect(record.show_log_link).toBe(true);
    expect(record.html).toContain("Something went wrong");
    expect(record.html).toContain("{{ error | escape }}");
    // "pages" has no create() - never offered for import, regardless of what was just written.
    expect(created).toEqual([]);
  });

  it("writes only show_log_link when URL mode is chosen - no html, no url", async () => {
    dir = await mkdtemp(join(tmpdir(), "error-page-generate-"));

    await handleErrorPage(dir, fakePrompts(URL_LABEL));

    const record = await readEntityRecord(dir, entity, "error-page");
    expect(record).toEqual({ show_log_link: true });
  });

  it("removes a stale error-page.liquid sidecar when switching an existing record to URL mode", async () => {
    dir = await mkdtemp(join(tmpdir(), "error-page-generate-"));
    await mkdir(join(dir, "pages"), { recursive: true });
    await writeFile(
      join(dir, "pages", "error-page.json"),
      JSON.stringify({ show_log_link: true })
    );
    await writeFile(
      join(dir, "pages", "error-page.liquid"),
      "<p>{{ error | escape }}</p>"
    );

    await handleErrorPage(dir, fakePrompts(URL_LABEL, true));

    expect(existsSync(join(dir, "pages", "error-page.liquid"))).toBe(false);
    expect(await readEntityRecord(dir, entity, "error-page")).toEqual({
      show_log_link: true,
    });
  });

  it("prompts before overwriting, and leaves existing content alone when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "error-page-generate-"));
    await mkdir(join(dir, "pages"), { recursive: true });
    await writeFile(
      join(dir, "pages", "error-page.json"),
      JSON.stringify({ show_log_link: false })
    );
    await writeFile(join(dir, "pages", "error-page.liquid"), "{{ keep me | escape }}");

    const prompts = fakePrompts(HTML_LABEL, false);
    await handleErrorPage(dir, prompts);

    expect(prompts.confirm).toHaveBeenCalledWith(
      '"pages/error-page.json" already exists - overwrite?'
    );
    expect(await readEntityRecord(dir, entity, "error-page")).toEqual({
      show_log_link: false,
      html: "{{ keep me | escape }}",
    });
  });

  it("overwrites existing content when confirmed", async () => {
    dir = await mkdtemp(join(tmpdir(), "error-page-generate-"));
    await mkdir(join(dir, "pages"), { recursive: true });
    await writeFile(
      join(dir, "pages", "error-page.json"),
      JSON.stringify({ show_log_link: false })
    );
    await writeFile(join(dir, "pages", "error-page.liquid"), "{{ old | escape }}");

    await handleErrorPage(dir, fakePrompts(HTML_LABEL, true));

    const record = await readEntityRecord(dir, entity, "error-page");
    expect(record.show_log_link).toBe(true);
    expect(record.html).toContain("Something went wrong");
  });
});
