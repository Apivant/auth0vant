import { afterEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isTenantConfigured,
  listTenantDirectories,
  loadTenantEnvFile,
  parseEnvValue,
  readAllTenantEnvValues,
  readTenantEnv,
  setEnvValue,
  writeTenantEnvValue,
} from "./tenantEnv.js";

describe("parseEnvValue", () => {
  it("reads a quoted value", () => {
    expect(
      parseEnvValue(['TENANT_DOMAIN="my-tenant.us.auth0.com"'], "TENANT_DOMAIN")
    ).toBe("my-tenant.us.auth0.com");
  });

  it("reads an unquoted value", () => {
    expect(parseEnvValue(["PORT=3333"], "PORT")).toBe("3333");
  });

  it("returns undefined when the key isn't present", () => {
    expect(parseEnvValue(['AUTH0_LOG="debug"'], "TENANT_DOMAIN")).toBeUndefined();
  });
});

describe("setEnvValue", () => {
  it("replaces an existing key's line in place, leaving other lines untouched", () => {
    const lines = ['AUTH0_LOG="debug"', 'TENANT_DOMAIN="old.auth0.com"', "PORT=3333"];

    expect(setEnvValue(lines, "TENANT_DOMAIN", "new.auth0.com")).toEqual([
      'AUTH0_LOG="debug"',
      'TENANT_DOMAIN="new.auth0.com"',
      "PORT=3333",
    ]);
  });

  it("appends the key when it isn't already present", () => {
    expect(
      setEnvValue(['AUTH0_LOG="debug"'], "TENANT_DOMAIN", "my-tenant.us.auth0.com")
    ).toEqual(['AUTH0_LOG="debug"', 'TENANT_DOMAIN="my-tenant.us.auth0.com"']);
  });
});

describe("isTenantConfigured", () => {
  const complete = {
    M2M_CLIENT_ID: "abc123",
    M2M_CLIENT_SECRET: "shh",
  };

  it("is true once every value is set", () => {
    expect(isTenantConfigured(complete)).toBe(true);
  });

  it("is true even when TENANT_DOMAIN is missing - domain is checked separately, from disk", () => {
    expect(isTenantConfigured({ ...complete, TENANT_DOMAIN: undefined })).toBe(true);
  });

  it.each(["M2M_CLIENT_ID", "M2M_CLIENT_SECRET"] as const)(
    "is false when %s is missing",
    (key) => {
      const { [key]: _omitted, ...rest } = complete;
      expect(isTenantConfigured(rest)).toBe(false);
    }
  );
});

describe("readTenantEnv / writeTenantEnvValue", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns an empty env when no .env file exists yet", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));

    expect(await readTenantEnv(dir)).toEqual({});
  });

  it("writes a new key and reads it back", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));

    await writeTenantEnvValue(dir, "TENANT_DOMAIN", "my-tenant.us.auth0.com");

    expect(await readTenantEnv(dir)).toEqual({
      TENANT_DOMAIN: "my-tenant.us.auth0.com",
    });
  });

  it("updates a key without disturbing a previously-written one", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));

    await writeTenantEnvValue(dir, "M2M_CLIENT_ID", "abc123");
    await writeTenantEnvValue(dir, "TENANT_DOMAIN", "my-tenant.us.auth0.com");
    await writeTenantEnvValue(dir, "M2M_CLIENT_ID", "xyz789");

    expect(await readTenantEnv(dir)).toEqual({
      M2M_CLIENT_ID: "xyz789",
      TENANT_DOMAIN: "my-tenant.us.auth0.com",
    });
  });
});

describe("readAllTenantEnvValues", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns an empty object when no .env file exists yet", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));

    expect(await readAllTenantEnvValues(dir)).toEqual({});
  });

  it("reads every key=value pair, not just the fixed TenantEnv keys", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));
    await writeFile(
      join(dir, ".env"),
      'TENANT_DOMAIN="acme.us.auth0.com"\nSLACK_WEBHOOK_URL="https://hooks.slack.com/x"\nPORT=3333\n'
    );

    expect(await readAllTenantEnvValues(dir)).toEqual({
      TENANT_DOMAIN: "acme.us.auth0.com",
      SLACK_WEBHOOK_URL: "https://hooks.slack.com/x",
      PORT: "3333",
    });
  });

  it("doesn't pick up a value only set in process.env, unlike loadTenantEnvFile", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));
    process.env.SLACK_WEBHOOK_URL = "https://ambient.example.com/shouldnt-count";

    expect(await readAllTenantEnvValues(dir)).toEqual({});

    delete process.env.SLACK_WEBHOOK_URL;
  });
});

describe("loadTenantEnvFile", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
    delete process.env.SESSION_TRANSFER_SUBJECT_TOKEN_TYPE;
    delete process.env.CLIENT_ID_abc123_SECRET;
  });

  it("loads every value from the tenant's .env file into process.env", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));
    await writeFile(
      join(dir, ".env"),
      'SESSION_TRANSFER_SUBJECT_TOKEN_TYPE="https://example.com/token"\nCLIENT_ID_abc123_SECRET="shh"\n'
    );

    loadTenantEnvFile(dir);

    expect(process.env.SESSION_TRANSFER_SUBJECT_TOKEN_TYPE).toBe(
      "https://example.com/token"
    );
    expect(process.env.CLIENT_ID_abc123_SECRET).toBe("shh");
  });

  it("doesn't override a value already set in process.env", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));
    await writeFile(
      join(dir, ".env"),
      'SESSION_TRANSFER_SUBJECT_TOKEN_TYPE="https://example.com/token"\n'
    );
    process.env.SESSION_TRANSFER_SUBJECT_TOKEN_TYPE =
      "https://override.example.com/token";

    loadTenantEnvFile(dir);

    expect(process.env.SESSION_TRANSFER_SUBJECT_TOKEN_TYPE).toBe(
      "https://override.example.com/token"
    );
  });
});

describe("listTenantDirectories", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns an empty list when the tenants root doesn't exist yet", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));

    expect(await listTenantDirectories(join(dir, "tenants"))).toEqual([]);
  });

  it("lists each tenant directory with its parsed env, ignoring non-directory entries", async () => {
    dir = await mkdtemp(join(tmpdir(), "tenant-env-test-"));
    const tenantsRoot = join(dir, "tenants");
    await mkdir(join(tenantsRoot, "acme"), { recursive: true });
    // TENANT_TYPE is no longer a parsed key (it lives in the tenant's own .auth0vant.json now) -
    // a stray leftover line from before that migration should just be ignored, not parsed back.
    await writeFile(
      join(tenantsRoot, "acme", ".env"),
      'TENANT_TYPE="PUSH"\nTENANT_DOMAIN="acme.us.auth0.com"\n'
    );
    await mkdir(join(tenantsRoot, "demo"), { recursive: true });
    await writeFile(tenantsRoot + "/not-a-tenant-dir.txt", "x");

    const tenants = await listTenantDirectories(tenantsRoot);

    expect(tenants.sort((a, b) => a.name.localeCompare(b.name))).toEqual([
      {
        name: "acme",
        env: { TENANT_DOMAIN: "acme.us.auth0.com" },
      },
      { name: "demo", env: {} },
    ]);
  });
});
