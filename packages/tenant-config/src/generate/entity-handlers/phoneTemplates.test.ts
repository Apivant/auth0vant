import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { findEntityDefinition } from "../../entityRegistry.js";

vi.mock("../../bootstrapTenant.js", () => ({ bootstrapTenant: vi.fn() }));

import { bootstrapTenant } from "../../bootstrapTenant.js";
import { handlePhoneTemplate } from "./phoneTemplates.js";

const entity = findEntityDefinition("phone-templates")!;

function fakeApi(templates: Record<string, unknown>[] = []) {
  return { phoneTemplates: { list: vi.fn().mockResolvedValue(templates) } };
}

function fakePrompts({
  type = "otp_verify",
  from = "",
}: { type?: string; from?: string } = {}): PromptSession {
  return {
    select: vi.fn().mockResolvedValueOnce(type),
    text: vi.fn().mockResolvedValueOnce(from),
    confirm: vi.fn(),
  } as unknown as PromptSession;
}

describe("handlePhoneTemplate", () => {
  let dir: string;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("creates a scaffold with the confirmed {{ code }} default body when nothing exists locally or on the tenant", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-templates-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);

    const created = await handlePhoneTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePrompts({ type: "otp_verify" }),
    });

    expect(await readEntityRecord(dir, entity, "otp_verify")).toEqual({
      type: "otp_verify",
      disabled: false,
      content: {
        syntax: "liquid",
        body: {
          text: "Your verification code is {{ code }}.",
          voice: "Your verification code is {{ code }}.",
        },
      },
    });
    // Genuinely new (no "id" yet) - reported so offerToImportCreated can offer to import it.
    expect(created).toEqual([{ entity, baseFileName: "otp_verify" }]);
  });

  it("includes the from address when one is given", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-templates-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);

    await handlePhoneTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePrompts({ type: "blocked_account", from: "+15551234567" }),
    });

    expect(await readEntityRecord(dir, entity, "blocked_account")).toEqual({
      type: "blocked_account",
      disabled: false,
      content: {
        syntax: "liquid",
        from: "+15551234567",
        body: {
          text: "We blocked your account due to suspicious activity. Contact support if this wasn't you.",
        },
      },
    });
  });

  it("labels each picker option with its friendly name alongside the machine type", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-templates-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);
    const prompts = fakePrompts();

    await handlePhoneTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts,
    });

    const [label, options] = vi.mocked(prompts.select).mock.calls[0];
    expect(label).toBe("Select a phone template:");
    expect(options).toContainEqual({
      label: "OTP Verification (otp_verify)",
      value: "otp_verify",
    });
  });

  it("fails without writing anything when the tenant already has this template type configured", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-templates-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi([{ id: "pt_123", type: "otp_verify" }]),
    } as never);

    await expect(
      handlePhoneTemplate({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        prompts: fakePrompts({ type: "otp_verify" }),
      })
    ).rejects.toThrow(/already configured on the tenant/);

    await expect(readEntityRecord(dir, entity, "otp_verify")).rejects.toThrow();
  });

  it("skips the live tenant check and preserves the existing body when a local file already exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "phone-templates-generate-"));
    await mkdir(join(dir, "phone-templates"), { recursive: true });
    await writeFile(
      join(dir, "phone-templates", "otp_verify.json"),
      JSON.stringify({
        id: "pt_123",
        type: "otp_verify",
        disabled: true,
        content: {
          syntax: "liquid",
          from: "+15550000000",
          body: { text: "{{ code }} is your code - custom wording" },
        },
      })
    );

    const created = await handlePhoneTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      // The real prompts.text() would substitute the existing value shown as its own default
      // when left blank - this fake just returns whatever's given directly, so re-supplying it
      // here simulates "the user kept what was already there."
      prompts: fakePrompts({ type: "otp_verify", from: "+15550000000" }),
    });

    expect(bootstrapTenant).not.toHaveBeenCalled();
    expect(await readEntityRecord(dir, entity, "otp_verify")).toEqual({
      id: "pt_123",
      type: "otp_verify",
      disabled: true,
      content: {
        syntax: "liquid",
        from: "+15550000000",
        body: { text: "{{ code }} is your code - custom wording" },
      },
    });
    // Already has an "id" - updating in place, not a new record for import to offer.
    expect(created).toEqual([]);
  });
});
