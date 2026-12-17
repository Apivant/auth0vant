import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  ManagementApiError,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";

vi.mock("../../bootstrapTenant.js", () => ({ bootstrapTenant: vi.fn() }));

import { bootstrapTenant } from "../../bootstrapTenant.js";
import { handleEmailProvider } from "./emailProvider.js";

const entity = findEntityDefinition("email-provider")!;

function fakeApi(getError?: unknown) {
  return {
    emailProvider: {
      get: getError
        ? vi.fn().mockRejectedValue(getError)
        : vi.fn().mockResolvedValue({ name: "smtp" }),
    },
  };
}

const NOT_FOUND = new ManagementApiError(404, "/emails/provider", "Not Found");

function fakePromptsForScript({
  selects = [],
  texts = [],
}: {
  selects?: string[];
  texts?: string[];
}): PromptSession {
  const select = vi.fn();
  selects.forEach((value) => select.mockResolvedValueOnce(value));
  const text = vi.fn();
  texts.forEach((value) => text.mockResolvedValueOnce(value));
  // A secret credential field never confirms anything anymore - it always becomes a ##NAME##
  // placeholder (see promptCredentialField's own comment) - confirm() should never be called by
  // handleEmailProvider at all.
  const confirm = vi.fn(() => {
    throw new Error("handleEmailProvider shouldn't call prompts.confirm() at all");
  });
  return { select, text, confirm } as unknown as PromptSession;
}

describe("handleEmailProvider", () => {
  let dir: string;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("always uses a ##NAME## placeholder for a secret field, without asking first", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(NOT_FOUND),
    } as never);

    const created = await handleEmailProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["mandrill"],
        texts: ["noreply@example.com", "API_KEY_ENV_VAR"],
      }),
    });

    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "mandrill",
      enabled: true,
      default_from_address: "noreply@example.com",
      credentials: { api_key: "##API_KEY_ENV_VAR##" },
    });
    // "email-provider" has no create() on its registry entry - never offered for import.
    expect(created).toEqual([]);

    // Stubs a blank entry for the placeholder it just wrote - no need to wait until the first
    // push/import to even know the env var exists.
    const env = await readFile(join(dir, ".env"), "utf-8");
    expect(env).toContain("API_KEY_ENV_VAR=");
  });

  it("falls back to a generated env var name when left blank", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(NOT_FOUND),
    } as never);

    await handleEmailProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["sendgrid"],
        texts: [
          "", // default from address, left blank
          "", // env var name, left blank -> generated default
        ],
      }),
    });

    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "sendgrid",
      enabled: true,
      credentials: { api_key: "##EMAIL_PROVIDER_API_KEY##" },
    });
  });

  it("keeps a credential field exactly as it is when it's already a ##NAME## placeholder, instead of asking for a new one", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-provider-generate-"));
    await mkdir(join(dir, "email-provider"), { recursive: true });
    await writeFile(
      join(dir, "email-provider", "provider.json"),
      JSON.stringify({
        name: "mandrill",
        enabled: true,
        credentials: { api_key: "##EXISTING_API_KEY##" },
      })
    );

    await handleEmailProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["mandrill"],
        texts: [""], // default from address only - no env var name prompt for api_key
      }),
    });

    expect(bootstrapTenant).not.toHaveBeenCalled();
    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "mandrill",
      enabled: true,
      credentials: { api_key: "##EXISTING_API_KEY##" },
    });
  });

  it("has no credential prompts at all for the Action-backed custom provider", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(NOT_FOUND),
    } as never);

    await handleEmailProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["custom"],
        texts: [""],
      }),
    });

    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "custom",
      enabled: true,
      credentials: {},
    });
  });

  it("fails without writing anything when the tenant already has a provider configured", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-provider-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);

    await expect(
      handleEmailProvider({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        prompts: fakePromptsForScript({}),
      })
    ).rejects.toThrow(/already configured on the tenant/);

    await expect(readEntityRecord(dir, entity, "provider")).rejects.toThrow();
  });

  it("skips the live tenant check and updates in place when a local file already exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-provider-generate-"));
    await mkdir(join(dir, "email-provider"), { recursive: true });
    await writeFile(
      join(dir, "email-provider", "provider.json"),
      JSON.stringify({
        name: "mandrill",
        enabled: false,
        credentials: { api_key: "##OLD_KEY##" },
      })
    );

    await handleEmailProvider({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePromptsForScript({
        selects: ["mandrill"],
        texts: [""], // default from address only - api_key is already a placeholder
      }),
    });

    expect(bootstrapTenant).not.toHaveBeenCalled();
    expect(await readEntityRecord(dir, entity, "provider")).toEqual({
      name: "mandrill",
      enabled: false,
      credentials: { api_key: "##OLD_KEY##" },
    });
  });
});
