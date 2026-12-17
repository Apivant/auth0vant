import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getPromptPartialsRecord,
  listPromptPartialsRecords,
  updatePromptPartialsRecord,
} from "./promptPartialsEntity.js";

type FakeNamespace = {
  get?: (...args: unknown[]) => Promise<unknown>;
  set?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(promptPartials: FakeNamespace): Auth0ManagementApiClient {
  return { promptPartials } as unknown as Auth0ManagementApiClient;
}

describe("getPromptPartialsRecord", () => {
  it("returns the response spread flat with its id", async () => {
    const api = fakeApi({
      get: async () => ({ login: { "form-content-end": "{{ a }}" } }),
    });

    await expect(getPromptPartialsRecord(api, "login")).resolves.toEqual({
      id: "login",
      login: { "form-content-end": "{{ a }}" },
    });
  });

  it("throws on an unknown prompt", async () => {
    await expect(
      getPromptPartialsRecord(fakeApi({}), "not-a-real-prompt")
    ).rejects.toThrow(/Unknown prompt/);
  });
});

describe("listPromptPartialsRecords", () => {
  it("returns a record for every prompt that resolves", async () => {
    const api = fakeApi({ get: async () => ({ login: {} }) });

    const records = await listPromptPartialsRecords(api);

    expect(records).toHaveLength(10);
    expect(records.map((r) => r.id).sort()).toEqual(
      [
        "login",
        "login-id",
        "login-password",
        "login-passwordless",
        "signup",
        "signup-id",
        "signup-password",
        "customized-consent",
        "passkeys",
        "confirmation",
      ].sort()
    );
  });

  it("never fires more than a handful of GETs at once, even across all 10 prompts", async () => {
    let active = 0;
    let maxActive = 0;
    const api = fakeApi({
      get: async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        active -= 1;
        return { login: {} };
      },
    });

    const records = await listPromptPartialsRecords(api);

    expect(records).toHaveLength(10);
    expect(maxActive).toBeLessThanOrEqual(5);
  });

  it("skips a prompt that answers 200 with nothing configured (not just a 404)", async () => {
    const api = fakeApi({
      get: async (id) => (id === "passkeys" ? {} : { login: {} }),
    });

    const records = await listPromptPartialsRecords(api);

    expect(records).toHaveLength(9);
    expect(records.some((r) => r.id === "passkeys")).toBe(false);
  });

  it("skips a prompt that 404s (no partials configured) instead of failing", async () => {
    const api = fakeApi({
      get: async (id) => {
        if (id === "passkeys") {
          throw new ManagementApiError(404, "/prompts/passkeys/partials", "Not Found");
        }
        return { login: {} };
      },
    });

    const records = await listPromptPartialsRecords(api);

    expect(records).toHaveLength(9);
    expect(records.some((r) => r.id === "passkeys")).toBe(false);
  });

  it("doesn't swallow an error that isn't a 404", async () => {
    const api = fakeApi({
      get: async (id) => {
        if (id === "passkeys") {
          throw new ManagementApiError(
            500,
            "/prompts/passkeys/partials",
            "Internal Server Error"
          );
        }
        return { login: {} };
      },
    });

    await expect(listPromptPartialsRecords(api)).rejects.toThrow(/500/);
  });
});

describe("updatePromptPartialsRecord", () => {
  it("strips the synthetic id before calling set(), then re-tags the response", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      set: async (prompt, screens) => {
        calls.push({ prompt, screens });
        return screens;
      },
    });

    await expect(
      updatePromptPartialsRecord(api, "login", {
        id: "login",
        login: { "form-content-end": "{{ a }}" },
      })
    ).resolves.toEqual({
      id: "login",
      login: { "form-content-end": "{{ a }}" },
    });

    expect(calls).toEqual([
      { prompt: "login", screens: { login: { "form-content-end": "{{ a }}" } } },
    ]);
  });

  it("throws on an unknown prompt", async () => {
    await expect(
      updatePromptPartialsRecord(fakeApi({}), "not-a-real-prompt", {})
    ).rejects.toThrow(/Unknown prompt/);
  });
});
