import { afterEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "./entityRegistry.js";
import {
  findNewLocalFiles,
  importAllNewFiles,
  importSingleFile,
  pushEntity,
  pushSingleFile,
} from "./pushEntity.js";

const fakeEntity: EntityDefinition = {
  name: "clients",
  displayName: "Clients",
  list: async () => [],
  get: async () => ({}),
  create: async (_api, body) => ({
    ...body,
    client_id: `created-${body.name as string}`,
  }),
  update: async (_api, id, body) => ({ ...body, client_id: id, updated: true }),
  delete: async () => {},
  identifierField: "client_id",
  fileName: (record) => String(record.name),
};

const fakeApi = {} as Auth0ManagementApiClient;

async function writeLocalFile(
  dir: string,
  fileName: string,
  record: Record<string, unknown>
): Promise<void> {
  await mkdir(join(dir, "clients"), { recursive: true });
  await writeFile(join(dir, "clients", `${fileName}.json`), JSON.stringify(record));
}

describe("pushSingleFile", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("updates the record and writes the response back", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });

    const { filePath } = await pushSingleFile(fakeApi, dir, fakeEntity, "My App");

    expect(filePath).toBe(join(dir, "clients", "My App.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ client_id: "abc123", name: "My App", updated: true });
  });

  it("throws when the file has no identifierField yet", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New App", { name: "New App" });

    await expect(pushSingleFile(fakeApi, dir, fakeEntity, "New App")).rejects.toThrow(
      /is missing "client_id".*use import/
    );
  });

  it("keeps the file at its current name even when the record's own name field differs", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "Renamed App" });

    const { filePath } = await pushSingleFile(fakeApi, dir, fakeEntity, "My App");

    expect(filePath).toBe(join(dir, "clients", "My App.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ client_id: "abc123", name: "Renamed App", updated: true });
  });

  it("resolves a ##NAME## placeholder from the tenant's .env and re-masks it before writing", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My App", {
      client_id: "abc123",
      name: "My App",
      webhook_url: "https://hooks.slack.com/##SLACK_TOKEN##",
    });
    await writeFile(join(dir, ".env"), 'SLACK_TOKEN="T000/B000/XYZ"\n');

    const entityEchoingBody: EntityDefinition = {
      ...fakeEntity,
      update: async (_api, id, body) => ({ ...body, client_id: id }),
    };

    const { filePath } = await pushSingleFile(fakeApi, dir, entityEchoingBody, "My App");

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written.webhook_url).toBe("https://hooks.slack.com/##SLACK_TOKEN##");
  });

  it("throws when a ##NAME## placeholder's env var isn't set in the tenant's .env", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My App", {
      client_id: "abc123",
      name: "My App",
      webhook_url: "https://hooks.slack.com/##SLACK_TOKEN##",
    });

    await expect(pushSingleFile(fakeApi, dir, fakeEntity, "My App")).rejects.toThrow(
      /"clients\/My App".*"SLACK_TOKEN"/
    );
  });

  it("restores secrets[].value from the local file when entity.hasSecrets, since the API never echoes it back", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My Action", {
      client_id: "abc123",
      name: "My Action",
      secrets: [{ name: "API_KEY", value: "##API_KEY##" }],
    });
    await writeFile(join(dir, ".env"), 'API_KEY="real-secret-value"\n');

    const entityWithSecrets: EntityDefinition = {
      ...fakeEntity,
      hasSecrets: true,
      update: async (_api, id, body) => ({
        client_id: id,
        name: body.name,
        secrets: (body.secrets as Record<string, unknown>[]).map((s) => ({
          name: s.name,
          updated_at: "2026-01-01T00:00:00.000Z",
        })),
      }),
    };

    const { filePath } = await pushSingleFile(
      fakeApi,
      dir,
      entityWithSecrets,
      "My Action"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      client_id: "abc123",
      name: "My Action",
      secrets: [
        {
          name: "API_KEY",
          value: "##API_KEY##",
          updated_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("passes the record through entity.beforeUpdate before calling update, with tenantDir", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });

    const calls: unknown[] = [];
    const entityWithBeforeUpdate: EntityDefinition = {
      ...fakeEntity,
      beforeUpdate: (tenantDir, record) => {
        calls.push(tenantDir);
        return { ...record, name: "Transformed" };
      },
    };

    const { filePath } = await pushSingleFile(
      fakeApi,
      dir,
      entityWithBeforeUpdate,
      "My App"
    );

    expect(calls).toEqual([dir]);
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ client_id: "abc123", name: "Transformed", updated: true });
  });

  it("passes the record through entity.resolveReferences before beforeUpdate and update, with api", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });

    const calls: unknown[] = [];
    const entityWithResolveReferences: EntityDefinition = {
      ...fakeEntity,
      resolveReferences: async (api, record) => {
        calls.push(api);
        return { ...record, name: "Resolved" };
      },
      beforeUpdate: (_tenantDir, record) => {
        calls.push(record.name);
        return record;
      },
    };

    const { filePath } = await pushSingleFile(
      fakeApi,
      dir,
      entityWithResolveReferences,
      "My App"
    );

    expect(calls).toEqual([fakeApi, "Resolved"]);
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ client_id: "abc123", name: "Resolved", updated: true });
  });

  it("calls entity.publishAfterWrite with the updated record's id and resolved local content, when defined", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My Module", {
      id: "abc123",
      name: "My Module",
      all_changes_published: true,
    });

    const calls: unknown[] = [];
    const entityWithPublish: EntityDefinition = {
      ...fakeEntity,
      identifierField: "id",
      publishAfterWrite: async (_api, id, record, context) => {
        calls.push({ id, record, context });
        return { version_number: 2 };
      },
    };

    await pushSingleFile(fakeApi, dir, entityWithPublish, "My Module");

    expect(calls).toEqual([
      {
        id: "abc123",
        record: { id: "abc123", name: "My Module", all_changes_published: true },
        context: { isImport: false },
      },
    ]);
  });

  it("re-fetches and writes entity.get's response when publishAfterWrite actually published something", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My Action", {
      id: "abc123",
      name: "My Action",
      all_changes_deployed: true,
    });

    const entityWithPublish: EntityDefinition = {
      ...fakeEntity,
      identifierField: "id",
      // update()'s own response is a pre-deploy snapshot - still "pending" - distinct from what
      // get() returns once the deploy has actually landed.
      update: async (_api, id, body) => ({ ...body, id, status: "pending" }),
      get: async () => ({
        id: "abc123",
        name: "My Action",
        status: "built",
        all_changes_deployed: true,
      }),
      publishAfterWrite: async () => ({ id: "v2" }),
    };

    const { filePath } = await pushSingleFile(
      fakeApi,
      dir,
      entityWithPublish,
      "My Action"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "abc123",
      name: "My Action",
      status: "built",
      all_changes_deployed: true,
    });
  });

  it("writes update()'s own response, not a re-fetch, when publishAfterWrite is a no-op", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My Action", {
      id: "abc123",
      name: "My Action",
      all_changes_deployed: false,
    });

    const entityWithPublish: EntityDefinition = {
      ...fakeEntity,
      identifierField: "id",
      update: async (_api, id, body) => ({ ...body, id, status: "pending" }),
      get: async () => {
        throw new Error("get() should not be called when nothing was published");
      },
      publishAfterWrite: async () => undefined,
    };

    const { filePath } = await pushSingleFile(
      fakeApi,
      dir,
      entityWithPublish,
      "My Action"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "abc123",
      name: "My Action",
      status: "pending",
      all_changes_deployed: false,
    });
  });

  it("still writes the real current state and re-throws when publishAfterWrite itself fails", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My Action", {
      id: "abc123",
      name: "My Action",
      all_changes_deployed: true,
    });

    const deployError = new Error("must be in the 'built' state");
    const entityWithFailingPublish: EntityDefinition = {
      ...fakeEntity,
      identifierField: "id",
      update: async (_api, id, body) => ({ ...body, id, status: "pending" }),
      // The code update landed, but the build never finished in time - get() reflects that real,
      // still-not-deployed state, distinct from both update()'s response and the local file's
      // original all_changes_deployed: true intent.
      get: async () => ({
        id: "abc123",
        name: "My Action",
        status: "pending",
        all_changes_deployed: false,
      }),
      publishAfterWrite: async () => {
        throw deployError;
      },
    };

    await expect(
      pushSingleFile(fakeApi, dir, entityWithFailingPublish, "My Action")
    ).rejects.toBe(deployError);

    const written = JSON.parse(
      await readFile(join(dir, "clients", "My Action.json"), "utf-8")
    );
    expect(written).toEqual({
      id: "abc123",
      name: "My Action",
      status: "pending",
      all_changes_deployed: false,
    });
  });

  it("still re-throws when even the recovery re-fetch fails after publishAfterWrite fails", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "My Action", {
      id: "abc123",
      name: "My Action",
      all_changes_deployed: true,
    });

    const deployError = new Error("must be in the 'built' state");
    const entityWithFailingEverything: EntityDefinition = {
      ...fakeEntity,
      identifierField: "id",
      update: async (_api, id, body) => ({ ...body, id, status: "pending" }),
      get: async () => {
        throw new Error("network error during recovery re-fetch");
      },
      publishAfterWrite: async () => {
        throw deployError;
      },
    };

    await expect(
      pushSingleFile(fakeApi, dir, entityWithFailingEverything, "My Action")
    ).rejects.toBe(deployError);
  });
});

describe("pushEntity", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("pushes existing records and reports new ones separately instead of erroring", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "Existing App", {
      client_id: "abc123",
      name: "Existing App",
    });
    await writeLocalFile(dir, "New App", { name: "New App" });

    const result = await pushEntity(fakeApi, dir, fakeEntity);

    expect(result.pushed).toEqual([join(dir, "clients", "Existing App.json")]);
    expect(result.newFiles).toEqual(["New App"]);
    expect(result.staleFiles).toEqual([]);
  });

  it("collects a 404 into staleFiles instead of erroring the whole batch", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "Still Here", { client_id: "abc123", name: "Still Here" });
    await writeLocalFile(dir, "Gone App", { client_id: "def456", name: "Gone App" });

    const entityWith404: EntityDefinition = {
      ...fakeEntity,
      update: async (api, id, body) => {
        if (id === "def456") {
          throw new ManagementApiError(404, "/clients/def456", "Not Found");
        }
        return fakeEntity.update!(api, id, body);
      },
    };

    const result = await pushEntity(fakeApi, dir, entityWith404);

    expect(result.pushed).toEqual([join(dir, "clients", "Still Here.json")]);
    expect(result.staleFiles).toEqual(["Gone App"]);
  });

  it("doesn't swallow an error that isn't a 404", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "Broken App", { client_id: "abc123", name: "Broken App" });

    const entityWith500: EntityDefinition = {
      ...fakeEntity,
      update: async () => {
        throw new ManagementApiError(500, "/clients/abc123", "Internal Server Error");
      },
    };

    await expect(pushEntity(fakeApi, dir, entityWith500)).rejects.toThrow(/500/);
  });
});

describe("findNewLocalFiles", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("lists only local files without an identifierField", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "Existing App", {
      client_id: "abc123",
      name: "Existing App",
    });
    await writeLocalFile(dir, "New App", { name: "New App" });

    expect(await findNewLocalFiles(dir, fakeEntity)).toEqual(["New App"]);
  });
});

describe("importSingleFile", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("creates the record and writes the response, including the new identifier", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New App", { name: "New App" });

    const { filePath } = await importSingleFile(fakeApi, dir, fakeEntity, "New App");

    expect(filePath).toBe(join(dir, "clients", "New App.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ name: "New App", client_id: "created-New App" });
  });

  it("throws when the file already has an identifierField", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "Existing App", {
      client_id: "abc123",
      name: "Existing App",
    });

    await expect(
      importSingleFile(fakeApi, dir, fakeEntity, "Existing App")
    ).rejects.toThrow(/already has "client_id".*use push/);
  });

  it("passes the record through entity.resolveReferences before create, with api", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New App", { name: "New App" });

    const calls: unknown[] = [];
    const entityWithResolveReferences: EntityDefinition = {
      ...fakeEntity,
      resolveReferences: async (api, record) => {
        calls.push(api);
        return { ...record, name: "Resolved" };
      },
    };

    const { filePath } = await importSingleFile(
      fakeApi,
      dir,
      entityWithResolveReferences,
      "New App"
    );

    expect(calls).toEqual([fakeApi]);
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ name: "Resolved", client_id: "created-Resolved" });
  });

  it("resolves a ##NAME## placeholder from the tenant's .env and re-masks it before writing", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New App", {
      name: "New App",
      webhook_url: "https://hooks.slack.com/##SLACK_TOKEN##",
    });
    await writeFile(join(dir, ".env"), 'SLACK_TOKEN="T000/B000/XYZ"\n');

    const entityEchoingBody: EntityDefinition = {
      ...fakeEntity,
      create: async (_api, body) => ({ ...body, client_id: "created-id" }),
    };

    const { filePath } = await importSingleFile(
      fakeApi,
      dir,
      entityEchoingBody,
      "New App"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written.webhook_url).toBe("https://hooks.slack.com/##SLACK_TOKEN##");
  });

  it("throws when a ##NAME## placeholder's env var isn't set in the tenant's .env", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New App", {
      name: "New App",
      webhook_url: "https://hooks.slack.com/##SLACK_TOKEN##",
    });

    await expect(importSingleFile(fakeApi, dir, fakeEntity, "New App")).rejects.toThrow(
      /"clients\/New App".*"SLACK_TOKEN"/
    );
  });

  it("restores secrets[].value from the local file when entity.hasSecrets, since the API never echoes it back", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New Action", {
      name: "New Action",
      secrets: [{ name: "API_KEY", value: "##API_KEY##" }],
    });
    await writeFile(join(dir, ".env"), 'API_KEY="real-secret-value"\n');

    const entityWithSecrets: EntityDefinition = {
      ...fakeEntity,
      hasSecrets: true,
      create: async (_api, body) => ({
        client_id: "created-id",
        name: body.name,
        secrets: (body.secrets as Record<string, unknown>[]).map((s) => ({
          name: s.name,
          updated_at: "2026-01-01T00:00:00.000Z",
        })),
      }),
    };

    const { filePath } = await importSingleFile(
      fakeApi,
      dir,
      entityWithSecrets,
      "New Action"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      client_id: "created-id",
      name: "New Action",
      secrets: [
        {
          name: "API_KEY",
          value: "##API_KEY##",
          updated_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("redeploys through update when the entity defines afterCreate", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New App", { name: "New App" });

    const entityWithAfterCreate: EntityDefinition = {
      ...fakeEntity,
      afterCreate: (record) => ({ ...record, callbacks: ["http://localhost:3000"] }),
    };

    const { filePath } = await importSingleFile(
      fakeApi,
      dir,
      entityWithAfterCreate,
      "New App"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      name: "New App",
      client_id: "created-New App",
      callbacks: ["http://localhost:3000"],
      updated: true,
    });
  });

  it("calls entity.publishAfterWrite with the new record's id, when defined and no afterCreate", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New Module", { name: "New Module" });

    const calls: unknown[] = [];
    const entityWithPublish: EntityDefinition = {
      ...fakeEntity,
      publishAfterWrite: async (_api, id, record, context) => {
        calls.push({ id, record, context });
        return undefined;
      },
    };

    await importSingleFile(fakeApi, dir, entityWithPublish, "New Module");

    expect(calls).toEqual([
      {
        id: "created-New Module",
        record: { name: "New Module" },
        context: { isImport: true },
      },
    ]);
  });

  it("re-fetches and writes entity.get's response when publishAfterWrite published something, with no afterCreate", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New Action", {
      name: "New Action",
      all_changes_deployed: true,
    });

    const entityWithPublish: EntityDefinition = {
      ...fakeEntity,
      create: async (_api, body) => ({
        ...body,
        client_id: "created-id",
        status: "pending",
      }),
      get: async () => ({
        client_id: "created-id",
        name: "New Action",
        status: "built",
        all_changes_deployed: true,
      }),
      publishAfterWrite: async () => ({ id: "v1" }),
    };

    const { filePath } = await importSingleFile(
      fakeApi,
      dir,
      entityWithPublish,
      "New Action"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      client_id: "created-id",
      name: "New Action",
      status: "built",
      all_changes_deployed: true,
    });
  });

  it("still writes the real current state and re-throws when publishAfterWrite fails, with no afterCreate", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New Action", {
      name: "New Action",
      all_changes_deployed: true,
    });

    const deployError = new Error("must be in the 'built' state");
    const entityWithFailingPublish: EntityDefinition = {
      ...fakeEntity,
      create: async (_api, body) => ({
        ...body,
        client_id: "created-id",
        status: "pending",
      }),
      get: async () => ({
        client_id: "created-id",
        name: "New Action",
        status: "pending",
        all_changes_deployed: false,
      }),
      publishAfterWrite: async () => {
        throw deployError;
      },
    };

    await expect(
      importSingleFile(fakeApi, dir, entityWithFailingPublish, "New Action")
    ).rejects.toBe(deployError);

    const written = JSON.parse(
      await readFile(join(dir, "clients", "New Action.json"), "utf-8")
    );
    expect(written).toEqual({
      client_id: "created-id",
      name: "New Action",
      status: "pending",
      all_changes_deployed: false,
    });
  });

  it("calls entity.publishAfterWrite after the afterCreate redeploy, with the redeployed record's id", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "New App", { name: "New App" });

    const calls: unknown[] = [];
    const entityWithBoth: EntityDefinition = {
      ...fakeEntity,
      afterCreate: (record) => ({ ...record, callbacks: ["http://localhost:3000"] }),
      publishAfterWrite: async (_api, id, record, context) => {
        calls.push({ id, record, context });
        return undefined;
      },
    };

    await importSingleFile(fakeApi, dir, entityWithBoth, "New App");

    expect(calls).toEqual([
      { id: "created-New App", record: { name: "New App" }, context: { isImport: true } },
    ]);
  });
});

describe("importAllNewFiles", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("imports every new local file and leaves existing ones alone", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeLocalFile(dir, "Existing App", {
      client_id: "abc123",
      name: "Existing App",
    });
    await writeLocalFile(dir, "New App One", { name: "New App One" });
    await writeLocalFile(dir, "New App Two", { name: "New App Two" });

    const { created } = await importAllNewFiles(fakeApi, dir, fakeEntity);

    expect(created.sort()).toEqual(
      [
        join(dir, "clients", "New App One.json"),
        join(dir, "clients", "New App Two.json"),
      ].sort()
    );
    const existing = JSON.parse(
      await readFile(join(dir, "clients", "Existing App.json"), "utf-8")
    );
    expect(existing).toEqual({ client_id: "abc123", name: "Existing App" });
  });
});

describe("singleton entities", () => {
  let dir: string;

  const fakeSingletonEntity: EntityDefinition = {
    name: "settings",
    displayName: "Settings",
    isSingleton: true,
    get: async () => ({}),
    update: async (_api, _id, body) => ({ ...body, updated: true }),
    fileName: () => "settings",
  };

  async function writeSettingsFile(
    testDir: string,
    record: Record<string, unknown>
  ): Promise<void> {
    await mkdir(join(testDir, "settings"), { recursive: true });
    await writeFile(join(testDir, "settings", "settings.json"), JSON.stringify(record));
  }

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("pushSingleFile updates a singleton with no identifierField check at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeSettingsFile(dir, { friendly_name: "Apivant" });

    const { filePath } = await pushSingleFile(
      fakeApi,
      dir,
      fakeSingletonEntity,
      "settings"
    );

    expect(filePath).toBe(join(dir, "settings", "settings.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ friendly_name: "Apivant", updated: true });
  });

  it("pushEntity treats a singleton's one file as existing, never as a new file to import", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeSettingsFile(dir, { friendly_name: "Apivant" });

    const result = await pushEntity(fakeApi, dir, fakeSingletonEntity);

    expect(result.pushed).toEqual([join(dir, "settings", "settings.json")]);
    expect(result.newFiles).toEqual([]);
  });

  it("findNewLocalFiles always returns empty for a singleton", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeSettingsFile(dir, { friendly_name: "Apivant" });

    expect(await findNewLocalFiles(dir, fakeSingletonEntity)).toEqual([]);
  });

  it("importSingleFile refuses to run on a singleton", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-test-"));
    await writeSettingsFile(dir, { friendly_name: "Apivant" });

    await expect(
      importSingleFile(fakeApi, dir, fakeSingletonEntity, "settings")
    ).rejects.toThrow(/singleton.*nothing to import/);
  });
});
