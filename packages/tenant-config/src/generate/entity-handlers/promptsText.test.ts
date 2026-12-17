import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";

vi.mock("../../bootstrapTenant.js", () => ({ bootstrapTenant: vi.fn() }));

import { bootstrapTenant } from "../../bootstrapTenant.js";
import { SCREEN_NAMES, handlePromptsText } from "./promptsText.js";

const entity = findEntityDefinition("prompts-text")!;
const HERE = dirname(fileURLToPath(import.meta.url));

function fakeApi(customTextResponse: unknown) {
  return { promptsCustomText: { get: vi.fn().mockResolvedValue(customTextResponse) } };
}

function fakePrompts({
  prompt = "login",
  language = "en",
  screen = "login",
  key = "title",
  confirmed = false,
}: {
  prompt?: string;
  language?: string;
  screen?: string;
  key?: string;
  confirmed?: boolean;
} = {}): PromptSession {
  return {
    select: vi.fn().mockResolvedValueOnce(prompt).mockResolvedValueOnce(screen),
    text: vi.fn().mockResolvedValueOnce(language).mockResolvedValueOnce(key),
    confirm: vi.fn().mockResolvedValue(confirmed),
  } as unknown as PromptSession;
}

describe("SCREEN_NAMES", () => {
  it("matches the OpenAPI schema's ScreenGroupNameEnum (run `npm run openapi:update` first if this fails)", () => {
    const text = readFileSync(
      join(HERE, "../../../../../tools/openapi/reference/prompts.md"),
      "utf-8"
    );
    const line = text.split("\n").find((l) => l.includes("`ScreenGroupNameEnum`"));
    if (!line) {
      throw new Error(
        "No ScreenGroupNameEnum line found in tools/openapi/reference/prompts.md"
      );
    }
    const fromReference = [...line.matchAll(/`([^`]+)`/g)]
      .map((m) => m[1])
      .filter((value) => value !== "ScreenGroupNameEnum" && value !== "screen");

    expect([...SCREEN_NAMES].sort()).toEqual([...fromReference].sort());
  });
});

describe("handlePromptsText", () => {
  let dir: string;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("creates a blank placeholder when nothing exists locally or on the tenant", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompts-text-generate-"));
    const api = fakeApi({});
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api,
    } as never);

    const created = await handlePromptsText({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePrompts(),
    });

    expect(api.promptsCustomText.get).toHaveBeenCalledWith("login", "en");
    expect(await readEntityRecord(dir, entity, "login-en")).toEqual({
      id: "login-en",
      login: { title: "" },
    });
    // "prompts-text" has no create() - never offered for import.
    expect(created).toEqual([]);
  });

  it("filters the screen picker down to the selected prompt's own screens", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompts-text-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi({}),
    } as never);
    const prompts = fakePrompts({ prompt: "reset-password", screen: "reset-password" });

    await handlePromptsText({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts,
    });

    const [label, options] = vi.mocked(prompts.select).mock.calls[1];
    expect(label).toBe("Select a screen:");
    expect(options).toContainEqual({
      label: "reset-password-success",
      value: "reset-password-success",
    });
    // Nowhere near every screen name - just reset-password's own 14, not all of SCREEN_NAMES.
    expect(options.length).toBeLessThan(SCREEN_NAMES.length);
  });

  it("falls back to every known screen name for a prompt with no screen mapping", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompts-text-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi({}),
    } as never);
    // "customized-consent" is a real prompt (PROMPT_NAMES) absent from the hand-sourced
    // SCREENS_BY_PROMPT mapping - see that const's own doc comment for why.
    const prompts = fakePrompts({
      prompt: "customized-consent",
      screen: "customized-consent",
    });

    await handlePromptsText({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts,
    });

    const [, options] = vi.mocked(prompts.select).mock.calls[1];
    expect(options).toHaveLength(SCREEN_NAMES.length);
  });

  it("fails without writing anything when the tenant already has real content", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompts-text-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi({ login: { title: "Welcome back" } }),
    } as never);

    await expect(
      handlePromptsText({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        prompts: fakePrompts(),
      })
    ).rejects.toThrow(/already has custom text configured/);

    await expect(readEntityRecord(dir, entity, "login-en")).rejects.toThrow();
  });

  it("skips the live tenant check and merges in when a local file already exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompts-text-generate-"));
    await mkdir(join(dir, "prompts-text"), { recursive: true });
    await writeFile(
      join(dir, "prompts-text", "login-en.json"),
      JSON.stringify({ id: "login-en", login: { description: "Sign in below" } })
    );

    await handlePromptsText({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePrompts({ screen: "login", key: "title" }),
    });

    expect(bootstrapTenant).not.toHaveBeenCalled();
    expect(await readEntityRecord(dir, entity, "login-en")).toEqual({
      id: "login-en",
      login: { description: "Sign in below", title: "" },
    });
  });

  it("confirms before overwriting a key that already has content", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompts-text-generate-"));
    await mkdir(join(dir, "prompts-text"), { recursive: true });
    await writeFile(
      join(dir, "prompts-text", "login-en.json"),
      JSON.stringify({ id: "login-en", login: { title: "Welcome back" } })
    );

    const prompts = fakePrompts({ confirmed: false });
    await handlePromptsText({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts,
    });

    expect(prompts.confirm).toHaveBeenCalledWith(
      '"login.title" already has content - overwrite with a blank placeholder?'
    );
    expect(
      (await readEntityRecord(dir, entity, "login-en")).login as Record<string, string>
    ).toEqual({ title: "Welcome back" });
  });

  it("re-prompts instead of aborting when the text key is left blank", async () => {
    dir = await mkdtemp(join(tmpdir(), "prompts-text-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi({}),
    } as never);
    const prompts = {
      select: vi.fn().mockResolvedValueOnce("login").mockResolvedValueOnce("login"),
      text: vi
        .fn()
        .mockResolvedValueOnce("en") // language
        .mockResolvedValueOnce("") // key, left blank
        .mockResolvedValueOnce("title"), // key, retried
      confirm: vi.fn().mockResolvedValue(false),
    } as unknown as PromptSession;

    await handlePromptsText({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts,
    });

    expect(await readEntityRecord(dir, entity, "login-en")).toEqual({
      id: "login-en",
      login: { title: "" },
    });
  });
});
