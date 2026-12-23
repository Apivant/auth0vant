import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import chalk from "chalk";
import type { ExistingTenant } from "auth0vant/packages/core/src/index.js";
import {
  buildTenantReportRows,
  buildTenantsReport,
  buildTenantsTerminalTable,
} from "./tenants.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function makeTokenResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  };
}

async function writeTenantConfig(
  tenantsRoot: string,
  name: string,
  config: Record<string, unknown>
): Promise<void> {
  const tenantDir = join(tenantsRoot, name);
  await mkdir(tenantDir, { recursive: true });
  await writeFile(join(tenantDir, ".auth0vant.json"), JSON.stringify(config));
}

async function writeTenantSettings(
  tenantsRoot: string,
  name: string,
  settings: Record<string, unknown>
): Promise<void> {
  const settingsDir = join(tenantsRoot, name, "settings");
  await mkdir(settingsDir, { recursive: true });
  await writeFile(join(settingsDir, "settings.json"), JSON.stringify(settings));
}

describe("buildTenantReportRows", () => {
  let tenantsRoot: string;

  beforeEach(async () => {
    tenantsRoot = await mkdtemp(join(tmpdir(), "tenants-report-test-"));
  });

  afterEach(async () => {
    await rm(tenantsRoot, { recursive: true, force: true });
    mockFetch.mockReset();
  });

  it("reports not ready with a note when the tenant has no domain configured", async () => {
    await writeTenantConfig(tenantsRoot, "no-domain", { tenant_type: "PUSH" });
    const tenants: ExistingTenant[] = [{ name: "no-domain", env: {} }];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows).toEqual([
      {
        folder: "no-domain",
        name: undefined,
        tag: undefined,
        type: "PUSH",
        domain: "-",
        ready: false,
        note: "no domain configured",
      },
    ]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("reports not ready with a note when M2M credentials are missing", async () => {
    await writeTenantConfig(tenantsRoot, "no-creds", {
      domain: "my-tenant.us.auth0.com",
      tenant_type: "PULL",
    });
    const tenants: ExistingTenant[] = [{ name: "no-creds", env: {} }];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows).toEqual([
      {
        folder: "no-creds",
        name: undefined,
        tag: undefined,
        type: "PULL",
        domain: "my-tenant.us.auth0.com",
        ready: false,
        note: "missing M2M credentials",
      },
    ]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("reports ready when a management token can actually be fetched", async () => {
    await writeTenantConfig(tenantsRoot, "ready-tenant", {
      domain: "my-tenant.us.auth0.com",
      tenant_type: "PUSH",
    });
    mockFetch.mockResolvedValue(
      makeTokenResponse({
        access_token: "fake-token",
        expires_in: 86400,
        scope: "read:clients",
      })
    );
    const tenants: ExistingTenant[] = [
      {
        name: "ready-tenant",
        env: { M2M_CLIENT_ID: "abc", M2M_CLIENT_SECRET: "secret" },
      },
    ];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows).toEqual([
      {
        folder: "ready-tenant",
        name: undefined,
        tag: undefined,
        type: "PUSH",
        domain: "my-tenant.us.auth0.com",
        ready: true,
        note: undefined,
      },
    ]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("reports not ready with the failure reason when the token request fails", async () => {
    await writeTenantConfig(tenantsRoot, "broken-tenant", {
      domain: "my-tenant.us.auth0.com",
      tenant_type: "PUSH",
    });
    mockFetch.mockResolvedValue(
      makeTokenResponse({ error: "access_denied" }, false, 401)
    );
    const tenants: ExistingTenant[] = [
      {
        name: "broken-tenant",
        env: { M2M_CLIENT_ID: "abc", M2M_CLIENT_SECRET: "wrong" },
      },
    ];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows[0].ready).toBe(false);
    expect(rows[0].note).toMatch(/Failed to get client credentials token/);
  });

  it("defaults type to '-' when tenant_type isn't set", async () => {
    await writeTenantConfig(tenantsRoot, "typeless", {
      domain: "my-tenant.us.auth0.com",
    });
    mockFetch.mockResolvedValue(
      makeTokenResponse({ access_token: "fake-token", expires_in: 86400 })
    );
    const tenants: ExistingTenant[] = [
      { name: "typeless", env: { M2M_CLIENT_ID: "abc", M2M_CLIENT_SECRET: "secret" } },
    ];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows[0].type).toBe("-");
  });

  it("reads the friendly name from settings/settings.json and the tag from .auth0vant.json", async () => {
    await writeTenantConfig(tenantsRoot, "named", {
      domain: "my-tenant.us.auth0.com",
      tenant_type: "PULL",
      tenant_tag: "prod",
    });
    await writeTenantSettings(tenantsRoot, "named", { friendly_name: "Acme Corp" });
    const tenants: ExistingTenant[] = [{ name: "named", env: {} }];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows[0].name).toBe("Acme Corp");
    expect(rows[0].tag).toBe("prod");
  });

  it("leaves name and tag undefined when neither is configured", async () => {
    await writeTenantConfig(tenantsRoot, "bare", {
      domain: "my-tenant.us.auth0.com",
    });
    const tenants: ExistingTenant[] = [{ name: "bare", env: {} }];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows[0].name).toBeUndefined();
    expect(rows[0].tag).toBeUndefined();
  });

  it("checks every tenant one at a time, not in parallel", async () => {
    await writeTenantConfig(tenantsRoot, "first", {
      domain: "first.us.auth0.com",
      tenant_type: "PULL",
    });
    await writeTenantConfig(tenantsRoot, "second", {
      domain: "second.us.auth0.com",
      tenant_type: "PUSH",
    });
    mockFetch.mockResolvedValue(
      makeTokenResponse({ access_token: "fake-token", expires_in: 86400 })
    );
    const tenants: ExistingTenant[] = [
      { name: "first", env: { M2M_CLIENT_ID: "a", M2M_CLIENT_SECRET: "b" } },
      { name: "second", env: { M2M_CLIENT_ID: "c", M2M_CLIENT_SECRET: "d" } },
    ];

    const rows = await buildTenantReportRows(tenants, tenantsRoot);

    expect(rows.map((r) => r.folder)).toEqual(["first", "second"]);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});

describe("buildTenantsReport", () => {
  it("renders a Markdown table with one row per tenant", () => {
    const content = buildTenantsReport([
      {
        folder: "acme",
        name: "Acme Corp",
        tag: "prod",
        type: "PUSH",
        domain: "acme.us.auth0.com",
        ready: true,
      },
      {
        folder: "sandbox",
        type: "DELETE",
        domain: "-",
        ready: false,
        note: "no domain configured",
      },
    ]);

    expect(content).toContain("# Tenants Report");
    expect(content).toContain("| Folder | Name | Tag | Type | Domain | Ready | Notes |");
    expect(content).toContain(
      "| acme | Acme Corp | prod | PUSH | acme.us.auth0.com | Yes |  |"
    );
    expect(content).toContain(
      "| sandbox | Not set | Not set | DELETE | - | No | no domain configured |"
    );
  });
});

describe("buildTenantsTerminalTable", () => {
  it("renders a bordered table with every tenant", () => {
    const output = buildTenantsTerminalTable([
      {
        folder: "acme",
        name: "Acme Corp",
        tag: "prod",
        type: "PUSH",
        domain: "acme.us.auth0.com",
        ready: true,
      },
      {
        folder: "sandbox",
        type: "DELETE",
        domain: "-",
        ready: false,
        note: "no domain configured",
      },
    ]);

    expect(output).toContain("┌");
    expect(output).toContain("acme");
    expect(output).toContain("Acme Corp");
    expect(output).toContain("sandbox");
    expect(output).toContain("no domain configured");
  });

  it("colors the Ready column instead of leaving it plain text", () => {
    // chalk disables color on its own (no TTY) under the test runner - force it on here so this
    // checks the chalk call is actually wired in, regardless of where this suite happens to run.
    const originalLevel = chalk.level;
    chalk.level = 1;
    try {
      const output = buildTenantsTerminalTable([
        { folder: "acme", type: "PUSH", domain: "acme.us.auth0.com", ready: true },
      ]);

      // eslint-disable-next-line no-control-regex -- deliberately checking for ANSI escapes
      expect(output).toMatch(/\x1b\[/);
    } finally {
      chalk.level = originalLevel;
    }
  });

  it("colors each tenant type by its blast radius", () => {
    const originalLevel = chalk.level;
    chalk.level = 1;
    try {
      const output = buildTenantsTerminalTable([
        { folder: "acme", type: "DELETE", domain: "acme.us.auth0.com", ready: true },
        { folder: "beta", type: "PUSH", domain: "beta.us.auth0.com", ready: true },
        { folder: "gamma", type: "PULL", domain: "gamma.us.auth0.com", ready: true },
      ]);

      expect(output).toContain(chalk.red("DELETE"));
      expect(output).toContain(chalk.yellow("PUSH"));
      expect(output).toContain(chalk.green("PULL"));
    } finally {
      chalk.level = originalLevel;
    }
  });

  it("leaves an unconfigured type ('-') as plain text", () => {
    const originalLevel = chalk.level;
    chalk.level = 1;
    try {
      const output = buildTenantsTerminalTable([
        { folder: "typeless", type: "-", domain: "typeless.us.auth0.com", ready: true },
      ]);

      expect(output).toContain("-");
      expect(output).not.toContain(chalk.red("-"));
      expect(output).not.toContain(chalk.yellow("-"));
      expect(output).not.toContain(chalk.green("-"));
    } finally {
      chalk.level = originalLevel;
    }
  });

  it("grays out a blank Name/Tag as 'Not set' instead of leaving the cell empty", () => {
    const originalLevel = chalk.level;
    chalk.level = 1;
    try {
      const output = buildTenantsTerminalTable([
        { folder: "bare", type: "PULL", domain: "bare.us.auth0.com", ready: true },
      ]);

      expect(output).toContain(chalk.gray("Not set"));
    } finally {
      chalk.level = originalLevel;
    }
  });
});
