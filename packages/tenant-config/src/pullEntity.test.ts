import { afterEach, describe, expect, it } from "vitest";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "./entityRegistry.js";
import { pullEntity, pullSingleFile } from "./pullEntity.js";

const fakeClients: Record<string, unknown>[] = [
  { client_id: "abc123", name: "My App", updated_at: "2026-01-01T00:00:00.000Z" },
  { client_id: "def456", name: "Other App" },
];

const fakeEntity: EntityDefinition = {
  name: "clients",
  displayName: "Clients",
  list: async () => fakeClients,
  get: async (_api, id) => fakeClients.find((c) => c.client_id === id)!,
  create: async (_api, body) => body,
  update: async (_api, _id, body) => body,
  delete: async () => {},
  identifierField: "client_id",
  fileName: (record) => String(record.name),
};

const fakeApi = {} as Auth0ManagementApiClient;

const fakeSingletonEntity: EntityDefinition = {
  name: "settings",
  displayName: "Settings",
  isSingleton: true,
  get: async () => ({ friendly_name: "Apivant" }),
  update: async (_api, _id, body) => body,
  fileName: () => "settings",
};

const fakeActionLikeEntity: EntityDefinition = {
  name: "actions",
  displayName: "Actions",
  list: async () => [],
  get: async () => {
    throw new Error("not used in this test");
  },
  create: async (_api, body) => body,
  update: async (_api, _id, body) => body,
  delete: async () => {},
  identifierField: "id",
  codeField: "code",
  fileName: (record) => String(record.name),
};

const fakeOptionalSingletonEntity: EntityDefinition = {
  name: "branding-ulp",
  displayName: "Branding ULP",
  isSingleton: true,
  get: async () => {
    throw new ManagementApiError(404, "/branding/templates/universal-login", "Not Found");
  },
  update: async (_api, _id, body) => body,
  codeField: "body",
  codeFileExtension: ".liquid",
  fileName: () => "template",
};

describe("pullEntity", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes one file per record, named after the entity's fileName", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));

    const result = await pullEntity(fakeApi, dir, fakeEntity);

    expect(result.pulled.sort()).toEqual(
      [join(dir, "clients", "My App.json"), join(dir, "clients", "Other App.json")].sort()
    );
    expect(result.staleFiles).toEqual([]);
    const written = JSON.parse(
      await readFile(join(dir, "clients", "My App.json"), "utf-8")
    );
    expect(written).toEqual({ client_id: "abc123", name: "My App" });
  });

  it("strips updated_at from a pulled record by default", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));

    await pullEntity(fakeApi, dir, fakeEntity);

    const written = JSON.parse(
      await readFile(join(dir, "clients", "My App.json"), "utf-8")
    );
    expect(written).toEqual({ client_id: "abc123", name: "My App" });
  });

  it("keeps updated_at when this tenant's .auth0vant.json opts in", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await writeFile(
      join(dir, ".auth0vant.json"),
      JSON.stringify({ keepUpdatedAt: true })
    );

    await pullEntity(fakeApi, dir, fakeEntity);

    const written = JSON.parse(
      await readFile(join(dir, "clients", "My App.json"), "utf-8")
    );
    expect(written).toEqual({
      client_id: "abc123",
      name: "My App",
      updated_at: "2026-01-01T00:00:00.000Z",
    });
  });

  it("collects a local file into staleFiles when its id isn't in the list response", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "Gone App.json"),
      JSON.stringify({ client_id: "zzz999", name: "Gone App" })
    );

    const result = await pullEntity(fakeApi, dir, fakeEntity);

    expect(result.staleFiles).toEqual(["Gone App"]);
    await expect(
      readFile(join(dir, "clients", "Gone App.json"), "utf-8")
    ).resolves.toBeDefined();
  });

  it("leaves a local file with no identifierField alone", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "New App.json"),
      JSON.stringify({ name: "New App" })
    );

    const result = await pullEntity(fakeApi, dir, fakeEntity);

    expect(result.staleFiles).toEqual([]);
  });

  it("keeps an existing record at its current filename even though its name has changed remotely", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "Old Name.json"),
      JSON.stringify({ client_id: "abc123", name: "Old Name" })
    );

    const result = await pullEntity(fakeApi, dir, fakeEntity);

    expect(result.pulled).toContain(join(dir, "clients", "Old Name.json"));
    await expect(access(join(dir, "clients", "My App.json"))).rejects.toThrow();
    const written = JSON.parse(
      await readFile(join(dir, "clients", "Old Name.json"), "utf-8")
    );
    expect(written).toEqual({ client_id: "abc123", name: "My App" });
  });

  it("collects a codeField record directory with no metadata.json into staleFiles instead of throwing", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "actions", "Custom Email Provider"), { recursive: true });
    await writeFile(
      join(dir, "actions", "Custom Email Provider", "code.js"),
      "exports.onExecuteCustomEmailProvider = () => {};"
    );

    const result = await pullEntity(fakeApi, dir, fakeActionLikeEntity);

    expect(result.staleFiles).toEqual(["Custom Email Provider"]);
  });

  it("writes a singleton straight to its one fixed file, with no staleFiles logic at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));

    const result = await pullEntity(fakeApi, dir, fakeSingletonEntity);

    expect(result.pulled).toEqual([join(dir, "settings", "settings.json")]);
    expect(result.staleFiles).toEqual([]);
    const written = JSON.parse(
      await readFile(join(dir, "settings", "settings.json"), "utf-8")
    );
    expect(written).toEqual({ friendly_name: "Apivant" });
  });

  it("leaves a singleton unpulled, with no local file, when get() 404s and none exists locally", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));

    const result = await pullEntity(fakeApi, dir, fakeOptionalSingletonEntity);

    expect(result).toEqual({ pulled: [], staleFiles: [] });
    await expect(access(join(dir, "branding-ulp"))).rejects.toThrow();
  });

  it("collects a singleton's existing local file into staleFiles when get() 404s", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "branding-ulp"), { recursive: true });
    await writeFile(
      join(dir, "branding-ulp", "template.json"),
      JSON.stringify({ body: "./branding-ulp/body.liquid" })
    );
    await writeFile(join(dir, "branding-ulp", "body.liquid"), "<!DOCTYPE html>...");

    const result = await pullEntity(fakeApi, dir, fakeOptionalSingletonEntity);

    expect(result).toEqual({ pulled: [], staleFiles: ["template"] });
    await expect(
      access(join(dir, "branding-ulp", "template.json"))
    ).resolves.toBeUndefined();
  });

  it("still throws a singleton's non-404 error", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    const failingEntity: EntityDefinition = {
      ...fakeOptionalSingletonEntity,
      get: async () => {
        throw new ManagementApiError(
          500,
          "/branding/templates/universal-login",
          "Server Error"
        );
      },
    };

    await expect(pullEntity(fakeApi, dir, failingEntity)).rejects.toThrow(/500/);
  });
});

describe("pullSingleFile", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("re-fetches the record identified by the existing file's identifierField", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "My App.json"),
      JSON.stringify({ client_id: "abc123", name: "My App", stale: true })
    );

    const filePath = await pullSingleFile(fakeApi, dir, fakeEntity, "My App");

    expect(filePath).toBe(join(dir, "clients", "My App.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ client_id: "abc123", name: "My App" });
  });

  it("keeps the existing filename even if the record's name changed since the last pull", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "Old Name.json"),
      JSON.stringify({ client_id: "abc123", name: "Old Name" })
    );

    const filePath = await pullSingleFile(fakeApi, dir, fakeEntity, "Old Name");

    expect(filePath).toBe(join(dir, "clients", "Old Name.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ client_id: "abc123", name: "My App" });
  });

  it("throws when the existing file has no value for identifierField", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "My App.json"),
      JSON.stringify({ name: "My App" })
    );

    await expect(pullSingleFile(fakeApi, dir, fakeEntity, "My App")).rejects.toThrow(
      /missing "client_id"/
    );
  });

  it("re-fetches a singleton with no identifier check at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "pull-test-"));
    await mkdir(join(dir, "settings"), { recursive: true });
    await writeFile(
      join(dir, "settings", "settings.json"),
      JSON.stringify({ friendly_name: "Stale Name" })
    );

    const filePath = await pullSingleFile(fakeApi, dir, fakeSingletonEntity, "settings");

    expect(filePath).toBe(join(dir, "settings", "settings.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ friendly_name: "Apivant" });
  });
});
