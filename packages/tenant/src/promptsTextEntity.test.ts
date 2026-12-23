import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  PROMPT_NAMES,
  getPromptsTextRecord,
  listPromptsTextRecords,
  parsePromptsTextId,
  updatePromptsTextRecord,
} from "./promptsTextEntity.js";

const HERE = dirname(fileURLToPath(import.meta.url));

// The committed, regenerated-by-`npm run openapi:update` reference doc is the one place this
// project keeps a copy of the real PromptGroupNameEnum (see update-schema.ts's "Enums" section) -
// reading it here means a `git diff tools/openapi/reference/prompts.md` after that command isn't
// the only way to notice PROMPT_NAMES has drifted; this test fails too, in CI and locally, without
// anyone needing to remember to check by hand.
function readPromptGroupNameEnumFromReference(): string[] {
  const text = readFileSync(
    join(HERE, "../../../tools/openapi/reference/prompts.md"),
    "utf-8"
  );
  const line = text.split("\n").find((l) => l.includes("`PromptGroupNameEnum`"));
  if (!line) {
    throw new Error(
      "No PromptGroupNameEnum line found in tools/openapi/reference/prompts.md"
    );
  }
  return [...line.matchAll(/`([^`]+)`/g)]
    .map((m) => m[1])
    .filter((value) => value !== "PromptGroupNameEnum" && value !== "prompt");
}

type FakeNamespaces = {
  promptsCustomText?: {
    get?: (...args: unknown[]) => Promise<unknown>;
    set?: (...args: unknown[]) => Promise<unknown>;
  };
  enabledLocales?: string[];
};

function fakeApi({
  promptsCustomText,
  enabledLocales,
}: FakeNamespaces): Auth0ManagementApiClient {
  return {
    promptsCustomText,
    settings: { get: async () => ({ enabled_locales: enabledLocales ?? [] }) },
  } as unknown as Auth0ManagementApiClient;
}

describe("PROMPT_NAMES", () => {
  it("matches the OpenAPI schema's PromptGroupNameEnum (run `npm run openapi:update` first if this fails)", () => {
    const fromReference = readPromptGroupNameEnumFromReference();

    expect([...PROMPT_NAMES].sort()).toEqual([...fromReference].sort());
  });
});

describe("parsePromptsTextId", () => {
  it("splits a simple prompt and language apart", () => {
    expect(parsePromptsTextId("login-en")).toEqual({ prompt: "login", language: "en" });
  });

  it("prefers the longest matching prompt name over a shorter prefix", () => {
    expect(parsePromptsTextId("login-id-en")).toEqual({
      prompt: "login-id",
      language: "en",
    });
    expect(parsePromptsTextId("mfa-sms-en")).toEqual({
      prompt: "mfa-sms",
      language: "en",
    });
  });

  it("handles a hyphenated prompt name with a hyphenated language", () => {
    expect(parsePromptsTextId("brute-force-protection-pt-BR")).toEqual({
      prompt: "brute-force-protection",
      language: "pt-BR",
    });
  });

  it("throws on an id with no known prompt name", () => {
    expect(() => parsePromptsTextId("not-a-real-prompt-en")).toThrow(/Unrecognized/);
  });

  it("throws on a known prompt name with no language suffix", () => {
    expect(() => parsePromptsTextId("login-")).toThrow(/Unrecognized/);
  });
});

describe("getPromptsTextRecord", () => {
  it("returns the response spread flat with its id", async () => {
    const api = fakeApi({
      promptsCustomText: { get: async () => ({ login: { title: "Welcome" } }) },
    });

    await expect(getPromptsTextRecord(api, "login-en")).resolves.toEqual({
      id: "login-en",
      login: { title: "Welcome" },
    });
  });

  it("throws on an unrecognized id", async () => {
    await expect(
      getPromptsTextRecord(fakeApi({}), "not-a-real-prompt-en")
    ).rejects.toThrow(/Unrecognized/);
  });
});

describe("listPromptsTextRecords", () => {
  it("fans out over every prompt x every enabled locale", async () => {
    const api = fakeApi({
      promptsCustomText: { get: async () => ({ login: { title: "Welcome" } }) },
      enabledLocales: ["en", "es"],
    });

    const records = await listPromptsTextRecords(api);

    expect(records).toHaveLength(PROMPT_NAMES.length * 2);
    expect(records.some((r) => r.id === "login-en")).toBe(true);
    expect(records.some((r) => r.id === "brute-force-protection-es")).toBe(true);
  });

  it("never fires more than a handful of GETs at once, even across every prompt x locale pair", async () => {
    let active = 0;
    let maxActive = 0;
    const api = fakeApi({
      promptsCustomText: {
        get: async () => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          await new Promise((resolve) => setTimeout(resolve, 1));
          active -= 1;
          return { login: { title: "Welcome" } };
        },
      },
      enabledLocales: ["en", "es", "fr", "de"],
    });

    const records = await listPromptsTextRecords(api);

    expect(records).toHaveLength(PROMPT_NAMES.length * 4);
    expect(maxActive).toBeLessThanOrEqual(5);
  });

  it("returns nothing when the tenant has no enabled locales", async () => {
    const api = fakeApi({
      promptsCustomText: { get: async () => ({ login: { title: "Welcome" } }) },
      enabledLocales: [],
    });

    await expect(listPromptsTextRecords(api)).resolves.toEqual([]);
  });

  it("skips a pair that answers 200 with nothing configured (not just a 404)", async () => {
    const api = fakeApi({
      promptsCustomText: {
        get: async (prompt) => (prompt === "login" ? {} : { common: {} }),
      },
      enabledLocales: ["en"],
    });

    const records = await listPromptsTextRecords(api);

    expect(records.some((r) => r.id === "login-en")).toBe(false);
    expect(records.some((r) => r.id === "common-en")).toBe(true);
  });

  it("skips a pair that 404s (nothing configured) instead of failing", async () => {
    const api = fakeApi({
      promptsCustomText: {
        get: async (prompt) => {
          if (prompt === "login") {
            throw new ManagementApiError(
              404,
              "/prompts/login/custom-text/en",
              "Not Found"
            );
          }
          return { common: {} };
        },
      },
      enabledLocales: ["en"],
    });

    const records = await listPromptsTextRecords(api);

    expect(records.some((r) => r.id === "login-en")).toBe(false);
    expect(records.some((r) => r.id === "common-en")).toBe(true);
  });

  it("doesn't swallow an error that isn't a 404", async () => {
    const api = fakeApi({
      promptsCustomText: {
        get: async (prompt) => {
          if (prompt === "login") {
            throw new ManagementApiError(
              500,
              "/prompts/login/custom-text/en",
              "Internal Server Error"
            );
          }
          return { common: {} };
        },
      },
      enabledLocales: ["en"],
    });

    await expect(listPromptsTextRecords(api)).rejects.toThrow(/500/);
  });
});

describe("updatePromptsTextRecord", () => {
  it("strips the synthetic id before calling set(), then re-tags the response", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      promptsCustomText: {
        set: async (prompt, language, screens) => {
          calls.push({ prompt, language, screens });
          return screens;
        },
      },
    });

    await expect(
      updatePromptsTextRecord(api, "login-en", {
        id: "login-en",
        login: { title: "Welcome" },
      })
    ).resolves.toEqual({
      id: "login-en",
      login: { title: "Welcome" },
    });

    expect(calls).toEqual([
      { prompt: "login", language: "en", screens: { login: { title: "Welcome" } } },
    ]);
  });

  it("throws on an unrecognized id", async () => {
    await expect(
      updatePromptsTextRecord(fakeApi({}), "not-a-real-prompt-en", {})
    ).rejects.toThrow(/Unrecognized/);
  });
});
