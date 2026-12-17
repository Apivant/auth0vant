import { afterEach, describe, expect, it, vi } from "vitest";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import type { EntityDefinition } from "./entityRegistry.js";
import {
  confirmAndRemoveMissingRecord,
  localEntityNames,
  localFileNames,
  localRecordsById,
  readEntityRecord,
  removeLocalRecord,
  writeEntityRecord,
} from "./localEntityFiles.js";

function fakePrompts(confirmed: boolean): PromptSession {
  return { confirm: vi.fn().mockResolvedValue(confirmed) } as unknown as PromptSession;
}

const fakeEntity: EntityDefinition = {
  name: "clients",
  displayName: "Clients",
  list: async () => [],
  get: async () => ({}),
  create: async () => ({}),
  update: async () => ({}),
  delete: async () => {},
  identifierField: "client_id",
  fileName: (record) => String(record.name),
};

const fakeActionEntity: EntityDefinition = {
  name: "actions",
  displayName: "Actions",
  list: async () => [],
  get: async () => ({}),
  create: async () => ({}),
  update: async () => ({}),
  delete: async () => {},
  identifierField: "id",
  codeField: "code",
  fileName: (record) => String(record.name),
};

const fakeTemplateEntity: EntityDefinition = {
  name: "branding-ulp",
  displayName: "Branding ULP",
  isSingleton: true,
  get: async () => ({}),
  update: async () => ({}),
  codeField: "body",
  codeFileExtension: ".liquid",
  fileName: () => "template",
};

const fakePartialsEntity: EntityDefinition = {
  name: "prompts-partials",
  displayName: "Prompts Partials",
  get: async () => ({}),
  update: async () => ({}),
  identifierField: "id",
  nestedCodeFields: true,
  codeFileExtension: ".liquid",
  fileName: (record) => String(record.id),
};

const fakeDatabaseConnectionEntity: EntityDefinition = {
  name: "database-connections",
  displayName: "Database Connections",
  list: async () => [],
  get: async () => ({}),
  create: async () => ({}),
  update: async () => ({}),
  delete: async () => {},
  identifierField: "id",
  codeMapPath: ["options", "customScripts"],
  fileName: (record) => String(record.name),
};

describe("writeEntityRecord", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes a record to <tenantDir>/<entity>/<fileName>.json, keys alphabetized", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakeEntity, {
      client_id: "abc123",
      name: "My App",
    });

    expect(filePath).toBe(join(dir, "clients", "My App.json"));
    expect(await readFile(filePath, "utf-8")).toBe(
      JSON.stringify({ client_id: "abc123", name: "My App" }, null, 2) + "\n"
    );
  });

  it("keeps writing to previousBaseFileName even when the record's name has changed", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "Old Name.json"),
      JSON.stringify({ client_id: "abc123", name: "Old Name" })
    );

    const filePath = await writeEntityRecord(
      dir,
      fakeEntity,
      { client_id: "abc123", name: "New Name" },
      "Old Name"
    );

    expect(filePath).toBe(join(dir, "clients", "Old Name.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ client_id: "abc123", name: "New Name" });
  });

  it("only derives a filename from entity.fileName when there's no previousBaseFileName (a brand-new record)", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakeEntity, {
      client_id: "abc123",
      name: "My App",
    });

    expect(filePath).toBe(join(dir, "clients", "My App.json"));
  });

  it("leaves other records' files alone", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "Other App.json"),
      JSON.stringify({ client_id: "def456", name: "Other App" })
    );

    await writeEntityRecord(dir, fakeEntity, { client_id: "abc123", name: "My App" });

    await expect(access(join(dir, "clients", "Other App.json"))).resolves.toBeUndefined();
  });
});

describe("readEntityRecord", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("reads and parses an existing local file", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "My App.json"),
      JSON.stringify({ client_id: "abc123", name: "My App" })
    );

    expect(await readEntityRecord(dir, fakeEntity, "My App")).toEqual({
      client_id: "abc123",
      name: "My App",
    });
  });

  it("resolves codeField's relative path into real inline source", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "My Action", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "My Action",
        code: "./actions/My Action/code.js",
      })
    );
    await writeFile(
      join(dir, "actions", "My Action", "code.js"),
      "module.exports = () => {};"
    );

    expect(await readEntityRecord(dir, fakeActionEntity, "My Action")).toEqual({
      id: "abc123",
      name: "My Action",
      code: "module.exports = () => {};",
    });
  });

  it("derives code.js's path from the record's current directory, not the stored (possibly stale) path", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "Renamed Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "Renamed Action", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "Renamed Action",
        // Stale: still points at the directory's name before someone renamed it by hand.
        code: "./actions/Old Action Name/code.js",
      })
    );
    await writeFile(
      join(dir, "actions", "Renamed Action", "code.js"),
      "module.exports = () => {};"
    );

    expect(await readEntityRecord(dir, fakeActionEntity, "Renamed Action")).toEqual({
      id: "abc123",
      name: "Renamed Action",
      code: "module.exports = () => {};",
    });
  });

  it("populates codeField from the sidecar file even when metadata.json has no such property at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "Generated Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "Generated Action", "metadata.json"),
      JSON.stringify({ id: "abc123", name: "Generated Action" })
    );
    await writeFile(
      join(dir, "actions", "Generated Action", "code.js"),
      "module.exports = () => {};"
    );

    expect(await readEntityRecord(dir, fakeActionEntity, "Generated Action")).toEqual({
      id: "abc123",
      name: "Generated Action",
      code: "module.exports = () => {};",
    });
  });

  it("leaves codeField absent when there's no property and no sidecar file either", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "Codeless Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "Codeless Action", "metadata.json"),
      JSON.stringify({ id: "abc123", name: "Codeless Action" })
    );

    expect(await readEntityRecord(dir, fakeActionEntity, "Codeless Action")).toEqual({
      id: "abc123",
      name: "Codeless Action",
    });
  });
});

describe("codeField sidecar round-trip", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes metadata.json and code.js together in the record's own directory", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakeActionEntity, {
      id: "abc123",
      name: "My Action",
      code: "module.exports = () => {};",
    });

    expect(filePath).toBe(join(dir, "actions", "My Action", "metadata.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "abc123",
      name: "My Action",
    });
    expect(await readFile(join(dir, "actions", "My Action", "code.js"), "utf-8")).toBe(
      "module.exports = () => {};"
    );
  });

  it("keeps writing the code property back as a path breadcrumb when the existing local file already had it", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "My Action", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "My Action",
        code: "./actions/My Action/code.js",
      })
    );

    const filePath = await writeEntityRecord(dir, fakeActionEntity, {
      id: "abc123",
      name: "My Action",
      code: "module.exports = () => { /* updated */ };",
    });

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "abc123",
      name: "My Action",
      code: "./actions/My Action/code.js",
    });
    expect(await readFile(join(dir, "actions", "My Action", "code.js"), "utf-8")).toBe(
      "module.exports = () => { /* updated */ };"
    );
  });

  it("stays without the code property on a later write when the existing local file never had it", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "My Action", "metadata.json"),
      JSON.stringify({ id: "abc123", name: "My Action" })
    );

    const filePath = await writeEntityRecord(dir, fakeActionEntity, {
      id: "abc123",
      name: "My Action",
      code: "module.exports = () => {};",
    });

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ id: "abc123", name: "My Action" });
  });

  it("round-trips through write then read back to the original inline source", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    const source = "module.exports = (event, api) => { api.access.deny('nope'); };";

    await writeEntityRecord(dir, fakeActionEntity, {
      id: "abc123",
      name: "My Action",
      code: source,
    });

    expect(await readEntityRecord(dir, fakeActionEntity, "My Action")).toEqual({
      id: "abc123",
      name: "My Action",
      code: source,
    });
  });

  it("leaves a record untouched when codeField is set but the record has no such field", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakeActionEntity, {
      id: "abc123",
      name: "New Action",
    });

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ id: "abc123", name: "New Action" });
  });

  it("uses codeFileExtension for the sidecar file name when set, instead of the .js default", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakeTemplateEntity, {
      body: "<!DOCTYPE html>...",
    });

    // Flattened - a singleton codeField entity has no baseFileName-named subdirectory at all
    // (see localEntityFiles.ts's recordDirectory); metadata and sidecar sit directly in
    // branding-ulp/, named by the entity's own fixed baseFileName.
    expect(filePath).toBe(join(dir, "branding-ulp", "template.json"));
    expect(await readFile(join(dir, "branding-ulp", "body.liquid"), "utf-8")).toBe(
      "<!DOCTYPE html>..."
    );
    expect(await readEntityRecord(dir, fakeTemplateEntity, "template")).toEqual({
      body: "<!DOCTYPE html>...",
    });
  });
});

describe("nestedCodeFields sidecar round-trip", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes each insertion point to its own .liquid file, nested under its screen", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakePartialsEntity, {
      id: "login",
      login: {
        "form-content-end": "{{ one }}",
        "form-footer-end": "{{ two }}",
      },
    });

    expect(filePath).toBe(join(dir, "prompts-partials", "login", "metadata.json"));
    expect(
      await readFile(
        join(dir, "prompts-partials", "login", "login", "form-content-end.liquid"),
        "utf-8"
      )
    ).toBe("{{ one }}");
    expect(
      await readFile(
        join(dir, "prompts-partials", "login", "login", "form-footer-end.liquid"),
        "utf-8"
      )
    ).toBe("{{ two }}");

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "login",
      login: {
        "form-content-end": "./prompts-partials/login/login/form-content-end.liquid",
        "form-footer-end": "./prompts-partials/login/login/form-footer-end.liquid",
      },
    });
  });

  it("round-trips through write then read back to the original nested Liquid source", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    await writeEntityRecord(dir, fakePartialsEntity, {
      "id": "signup",
      "signup": { "form-content-end": "{{ a }}" },
      "signup-id": { "form-footer-start": "{{ b }}" },
    });

    expect(await readEntityRecord(dir, fakePartialsEntity, "signup")).toEqual({
      "id": "signup",
      "signup": { "form-content-end": "{{ a }}" },
      "signup-id": { "form-footer-start": "{{ b }}" },
    });
  });

  it("removes the whole directory instead of writing an empty metadata.json when the record has no content left", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await writeEntityRecord(dir, fakePartialsEntity, {
      id: "login",
      login: { "form-content-end": "{{ one }}" },
    });
    await expect(
      access(join(dir, "prompts-partials", "login", "metadata.json"))
    ).resolves.toBeUndefined();

    await writeEntityRecord(dir, fakePartialsEntity, { id: "login" });

    await expect(access(join(dir, "prompts-partials", "login"))).rejects.toThrow();
  });

  it("treats a record with only empty screen objects as having no content either", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    await writeEntityRecord(dir, fakePartialsEntity, { id: "login", login: {} });

    await expect(access(join(dir, "prompts-partials", "login"))).rejects.toThrow();
  });

  it("leaves other prompts' directories alone when one is emptied", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await writeEntityRecord(dir, fakePartialsEntity, {
      id: "signup",
      signup: { "form-content-end": "{{ keep me }}" },
    });

    await writeEntityRecord(dir, fakePartialsEntity, { id: "login" });

    await expect(
      access(join(dir, "prompts-partials", "signup", "metadata.json"))
    ).resolves.toBeUndefined();
  });

  it("reads from the real directory structure, not metadata.json's stored paths", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "prompts-partials", "login", "login"), { recursive: true });
    await writeFile(
      join(dir, "prompts-partials", "login", "metadata.json"),
      JSON.stringify({ id: "login", login: { "form-content-end": "stale/path.liquid" } })
    );
    await writeFile(
      join(dir, "prompts-partials", "login", "login", "form-content-end.liquid"),
      "{{ real }}"
    );

    expect(await readEntityRecord(dir, fakePartialsEntity, "login")).toEqual({
      id: "login",
      login: { "form-content-end": "{{ real }}" },
    });
  });
});

describe("codeMapPath sidecar round-trip", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes each customScripts entry to its own sidecar, replacing it with a record-relative path", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakeDatabaseConnectionEntity, {
      id: "con_1",
      name: "my-database",
      strategy: "auth0",
      options: {
        customScripts: {
          login: "function login(email, password, callback) {}",
          create: "function create(user, callback) {}",
        },
      },
    });

    expect(filePath).toBe(
      join(dir, "database-connections", "my-database", "metadata.json")
    );
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "con_1",
      name: "my-database",
      strategy: "auth0",
      options: { customScripts: { login: "./login.js", create: "./create.js" } },
    });
    expect(
      await readFile(
        join(dir, "database-connections", "my-database", "login.js"),
        "utf-8"
      )
    ).toBe("function login(email, password, callback) {}");
  });

  it("leaves a record with no customScripts untouched, beyond the usual directory layout", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    const filePath = await writeEntityRecord(dir, fakeDatabaseConnectionEntity, {
      id: "con_1",
      name: "my-database",
      strategy: "auth0",
      options: { passwordPolicy: "good" },
    });

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "con_1",
      name: "my-database",
      strategy: "auth0",
      options: { passwordPolicy: "good" },
    });
  });

  it("round-trips through write then read back to the original inline scripts", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));

    await writeEntityRecord(dir, fakeDatabaseConnectionEntity, {
      id: "con_1",
      name: "my-database",
      strategy: "auth0",
      options: { customScripts: { login: "function login() {}" } },
    });

    expect(
      await readEntityRecord(dir, fakeDatabaseConnectionEntity, "my-database")
    ).toEqual({
      id: "con_1",
      name: "my-database",
      strategy: "auth0",
      options: { customScripts: { login: "function login() {}" } },
    });
  });

  it("reads a script path relative to the record's own current directory, not a stale stored one", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "database-connections", "renamed-database"), {
      recursive: true,
    });
    await writeFile(
      join(dir, "database-connections", "renamed-database", "metadata.json"),
      JSON.stringify({
        id: "con_1",
        name: "renamed-database",
        options: { customScripts: { login: "./login.js" } },
      })
    );
    await writeFile(
      join(dir, "database-connections", "renamed-database", "login.js"),
      "function login() {}"
    );

    expect(
      await readEntityRecord(dir, fakeDatabaseConnectionEntity, "renamed-database")
    ).toEqual({
      id: "con_1",
      name: "renamed-database",
      options: { customScripts: { login: "function login() {}" } },
    });
  });

  it("leaves a non-path customScripts value as-is on read, e.g. hand-authored inline content", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "database-connections", "my-database"), { recursive: true });
    await writeFile(
      join(dir, "database-connections", "my-database", "metadata.json"),
      JSON.stringify({
        id: "con_1",
        name: "my-database",
        options: { customScripts: { login: "function login() { /* inline */ }" } },
      })
    );

    expect(
      await readEntityRecord(dir, fakeDatabaseConnectionEntity, "my-database")
    ).toEqual({
      id: "con_1",
      name: "my-database",
      options: { customScripts: { login: "function login() { /* inline */ }" } },
    });
  });
});

describe("removeLocalRecord", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("deletes a flat file", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(join(dir, "clients", "Gone App.json"), "{}");

    await removeLocalRecord(dir, fakeEntity, "Gone App");

    await expect(access(join(dir, "clients", "Gone App.json"))).rejects.toThrow();
  });

  it("deletes a codeField entity's whole record directory", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "Gone Action"), { recursive: true });
    await writeFile(join(dir, "actions", "Gone Action", "metadata.json"), "{}");
    await writeFile(join(dir, "actions", "Gone Action", "code.js"), "");

    await removeLocalRecord(dir, fakeActionEntity, "Gone Action");

    await expect(access(join(dir, "actions", "Gone Action"))).rejects.toThrow();
  });
});

describe("confirmAndRemoveMissingRecord", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("deletes the file and returns true when confirmed", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(join(dir, "clients", "Gone App.json"), "{}");

    const result = await confirmAndRemoveMissingRecord(
      fakePrompts(true),
      dir,
      fakeEntity,
      "Gone App"
    );

    expect(result).toBe(true);
    await expect(access(join(dir, "clients", "Gone App.json"))).rejects.toThrow();
  });

  it("leaves the file in place and returns false when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(join(dir, "clients", "Gone App.json"), "{}");

    const result = await confirmAndRemoveMissingRecord(
      fakePrompts(false),
      dir,
      fakeEntity,
      "Gone App"
    );

    expect(result).toBe(false);
    await expect(access(join(dir, "clients", "Gone App.json"))).resolves.toBeUndefined();
  });

  it("removes the whole record directory - metadata and code together - for a codeField entity", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "Gone Action"), { recursive: true });
    await writeFile(join(dir, "actions", "Gone Action", "metadata.json"), "{}");
    await writeFile(join(dir, "actions", "Gone Action", "code.js"), "");

    const result = await confirmAndRemoveMissingRecord(
      fakePrompts(true),
      dir,
      fakeActionEntity,
      "Gone Action"
    );

    expect(result).toBe(true);
    await expect(access(join(dir, "actions", "Gone Action"))).rejects.toThrow();
  });
});

describe("localEntityNames", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("lists only registered entity directories that exist locally", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await mkdir(join(dir, "not-a-registered-entity"), { recursive: true });

    expect(await localEntityNames(dir)).toEqual(["clients"]);
  });

  it("returns an empty list when the tenant directory doesn't exist", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    expect(await localEntityNames(join(dir, "missing"))).toEqual([]);
  });
});

describe("localFileNames", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("lists local file names without their .json extension", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(join(dir, "clients", "My App.json"), "{}");
    await writeFile(join(dir, "clients", "notes.txt"), "ignore me");

    expect(await localFileNames(dir, fakeEntity)).toEqual(["My App"]);
  });

  it("returns an empty list when the entity directory doesn't exist locally", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    expect(await localFileNames(dir, fakeEntity)).toEqual([]);
  });

  it("lists subdirectory names, not .json files, for a codeField entity", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "My Action"), { recursive: true });
    await writeFile(join(dir, "actions", "My Action", "metadata.json"), "{}");
    await writeFile(join(dir, "actions", "My Action", "code.js"), "");

    expect(await localFileNames(dir, fakeActionEntity)).toEqual(["My Action"]);
  });

  it("lists subdirectory names for a nestedCodeFields entity too", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "prompts-partials", "login", "login"), { recursive: true });
    await writeFile(join(dir, "prompts-partials", "login", "metadata.json"), "{}");

    expect(await localFileNames(dir, fakePartialsEntity)).toEqual(["login"]);
  });

  it("lists the flat .json file for a singleton codeField entity, not a subdirectory", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "branding-ulp"), { recursive: true });
    await writeFile(join(dir, "branding-ulp", "template.json"), "{}");
    await writeFile(join(dir, "branding-ulp", "body.liquid"), "");

    expect(await localFileNames(dir, fakeTemplateEntity)).toEqual(["template"]);
  });
});

describe("localRecordsById", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("maps each local record's identifierField to the file it already lives in", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "My App.json"),
      JSON.stringify({ client_id: "abc123", name: "My App" })
    );
    await writeFile(
      join(dir, "clients", "Other App.json"),
      JSON.stringify({ client_id: "def456", name: "Other App" })
    );

    expect(await localRecordsById(dir, fakeEntity)).toEqual(
      new Map([
        ["abc123", "My App"],
        ["def456", "Other App"],
      ])
    );
  });

  it("skips a local file with no identifierField", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "New App.json"),
      JSON.stringify({ name: "New App" })
    );

    expect(await localRecordsById(dir, fakeEntity)).toEqual(new Map());
  });

  it("reads metadata.json out of each record's own directory for a codeField entity", async () => {
    dir = await mkdtemp(join(tmpdir(), "local-files-test-"));
    await mkdir(join(dir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "My Action", "metadata.json"),
      JSON.stringify({ id: "abc123", name: "My Action" })
    );

    expect(await localRecordsById(dir, fakeActionEntity)).toEqual(
      new Map([["abc123", "My Action"]])
    );
  });
});
