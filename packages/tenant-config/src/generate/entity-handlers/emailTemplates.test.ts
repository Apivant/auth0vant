import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
import { DEFAULT_BODIES, handleEmailTemplate } from "./emailTemplates.js";

const entity = findEntityDefinition("email-templates")!;

function fakeApi(getError?: unknown) {
  return {
    emailTemplates: {
      get: getError
        ? vi.fn().mockRejectedValue(getError)
        : vi.fn().mockResolvedValue({ subject: "Welcome back" }),
    },
  };
}

function fakePrompts({
  name = "welcome_email",
  subject = "Welcome!",
}: { name?: string; subject?: string } = {}): PromptSession {
  return {
    select: vi.fn().mockResolvedValueOnce(name),
    text: vi.fn().mockResolvedValueOnce(subject),
    confirm: vi.fn(),
  } as unknown as PromptSession;
}

describe("handleEmailTemplate", () => {
  let dir: string;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("creates a simple default scaffold when nothing exists locally or on the tenant", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-templates-generate-"));
    const notFound = new ManagementApiError(
      404,
      "/email-templates/welcome_email",
      "Not Found"
    );
    const api = fakeApi(notFound);
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api,
    } as never);

    const created = await handleEmailTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePrompts(),
    });

    expect(api.emailTemplates.get).toHaveBeenCalledWith("welcome_email");
    expect(await readEntityRecord(dir, entity, "welcome_email")).toEqual({
      template: "welcome_email",
      subject: "Welcome!",
      from: "",
      body: DEFAULT_BODIES.welcome_email,
      syntax: "liquid",
      enabled: true,
    });
    // "email-templates" has no create() on its registry entry - never offered for import.
    expect(created).toEqual([]);
  });

  it("has a default body for every known template name", () => {
    for (const [name, body] of Object.entries(DEFAULT_BODIES)) {
      expect(body, `missing default body for "${name}"`).toBeTruthy();
    }
  });

  it("labels each picker option with its friendly name alongside the machine name", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-templates-generate-"));
    const notFound = new ManagementApiError(
      404,
      "/email-templates/welcome_email",
      "Not Found"
    );
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(notFound),
    } as never);
    const prompts = fakePrompts();

    await handleEmailTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts,
    });

    const [label, options] = vi.mocked(prompts.select).mock.calls[0];
    expect(label).toBe("Select an email template:");
    expect(options).toContainEqual({
      label: "Welcome Email (welcome_email)",
      value: "welcome_email",
    });
  });

  it("fails without writing anything when the tenant already has this template configured", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-templates-generate-"));
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(),
    } as never);

    await expect(
      handleEmailTemplate({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        prompts: fakePrompts(),
      })
    ).rejects.toThrow(/already configured on the tenant/);

    await expect(readEntityRecord(dir, entity, "welcome_email")).rejects.toThrow();
  });

  it("skips the live tenant check and updates in place when a local file already exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-templates-generate-"));
    await mkdir(join(dir, "email-templates", "welcome_email"), { recursive: true });
    await writeFile(
      join(dir, "email-templates", "welcome_email", "metadata.json"),
      JSON.stringify({
        template: "welcome_email",
        subject: "Old subject",
        enabled: false,
      })
    );
    await writeFile(
      join(dir, "email-templates", "welcome_email", "body.liquid"),
      "{{ existing }}"
    );

    await handleEmailTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts: fakePrompts({ subject: "New subject" }),
    });

    expect(bootstrapTenant).not.toHaveBeenCalled();
    expect(await readEntityRecord(dir, entity, "welcome_email")).toEqual({
      template: "welcome_email",
      subject: "New subject",
      from: "",
      body: "{{ existing }}",
      syntax: "liquid",
      enabled: false,
    });
  });

  it("re-prompts instead of aborting when the subject is left blank", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-templates-generate-"));
    const notFound = new ManagementApiError(
      404,
      "/email-templates/welcome_email",
      "Not Found"
    );
    vi.mocked(bootstrapTenant).mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: dir,
      api: fakeApi(notFound),
    } as never);
    const prompts = {
      select: vi.fn().mockResolvedValueOnce("welcome_email"),
      text: vi
        .fn()
        .mockResolvedValueOnce("") // subject, left blank
        .mockResolvedValueOnce("Welcome!"), // subject, retried
      confirm: vi.fn(),
    } as unknown as PromptSession;

    await handleEmailTemplate({
      tenantsRoot: "/tenants-root",
      tenantName: "my-tenant",
      tenantDir: dir,
      prompts,
    });

    expect(await readEntityRecord(dir, entity, "welcome_email")).toEqual({
      template: "welcome_email",
      subject: "Welcome!",
      from: "",
      body: DEFAULT_BODIES.welcome_email,
      syntax: "liquid",
      enabled: true,
    });
  });
});
