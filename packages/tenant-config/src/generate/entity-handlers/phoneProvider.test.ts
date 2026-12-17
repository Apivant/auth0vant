import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";

vi.mock("../../bootstrapTenant.js", () => ({ bootstrapTenant: vi.fn() }));

import { bootstrapTenant } from "../../bootstrapTenant.js";
import { handlePhoneProvider } from "./phoneProvider.js";

const entity = findEntityDefinition("phone-provider")!;

function fakeApi(providers: Record<string, unknown>[] = []) {
  return { phoneProvider: { list: vi.fn().mockResolvedValue(providers) } };
}

function fakePromptsForScript({
  selects = [],
  texts = [],
  confirms = [],
}: {
  selects?: string[];
  texts?: string[];
  confirms?: boolean[];
}): PromptSession {
  const select = vi.fn();
  selects.forEach((value) => select.mockResolvedValueOnce(value));
  const text = vi.fn();
  texts.forEach((value) => text.mockResolvedValueOnce(value));
  const confirm = vi.fn();
  confirms.forEach((value) => confirm.mockResolvedValueOnce(value));
  return { select, text, confirm } as unknown as PromptSession;
}

describe("handlePhoneProvider", () => {
  let dir: string;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("creates a twilio scaffold with a ##NAME## placeholder for the auth token, without asking first", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);

    const created = await handlePhoneProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["twilio"],
        texts: [
          "AUTH_TOKEN_ENV_VAR", // env var name for auth_token
          "AC123", // Twilio Account SID
          "", // default from, left blank
          "", // messaging service sid, left blank
        ],
        confirms: [true, false], // text delivery on, voice off
      }),
    });

    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "twilio",
      disabled: false,
      credentials: { auth_token: "##AUTH_TOKEN_ENV_VAR##" },
      configuration: { sid: "AC123", delivery_methods: ["text"] },
    });
    // "phone-provider" has no create() on its registry entry - never offered for import.
    expect(created).toEqual([]);

    const env = await readFile(join(dir, ".env"), "utf-8");
    expect(env).toContain("AUTH_TOKEN_ENV_VAR=");
  });

  it("creates a custom scaffold with no credential prompts at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);

    await handlePhoneProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["custom"],
        confirms: [false, true], // text off, voice on
      }),
    });

    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "custom",
      disabled: false,
      credentials: {},
      configuration: { delivery_methods: ["voice"] },
    });
  });

  it("re-prompts instead of aborting when neither delivery method is enabled", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);

    await handlePhoneProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["custom"],
        confirms: [false, false, true, true], // first attempt: neither; retry: both
      }),
    });

    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "custom",
      disabled: false,
      credentials: {},
      configuration: { delivery_methods: ["text", "voice"] },
    });
  });

  it("fails without writing anything when the tenant already has a phone provider configured", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi([{ id: "pp_123", name: "twilio" }]),
    } as never);

    await expect(
      handlePhoneProvider({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        prompts: fakePromptsForScript({}),
      })
    ).rejects.toThrow(/already configured on the tenant/);

    await expect(readEntityRecord(dir, entity, "provider")).rejects.toThrow();
  });

  it("skips the live tenant check and keeps an existing placeholder credential as-is when a local file already exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-provider-generate-"));
    await mkdir(join(dir, "phone-provider"), { recursive: true });
    await writeFile(
      join(dir, "phone-provider", "provider.json"),
      JSON.stringify({
        id: "pp_123",
        name: "twilio",
        disabled: true,
        credentials: { auth_token: "##OLD_TOKEN##" },
        configuration: { sid: "AC_OLD", delivery_methods: ["voice"] },
      })
    );

    await handlePhoneProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["twilio"],
        texts: ["AC_OLD", "", ""],
        confirms: [false, true],
      }),
    });

    expect(bootstrapTenant).not.toHaveBeenCalled();
    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      id: "pp_123",
      name: "twilio",
      disabled: true,
      credentials: { auth_token: "##OLD_TOKEN##" },
      configuration: { sid: "AC_OLD", delivery_methods: ["voice"] },
    });
  });
});
