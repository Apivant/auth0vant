import { afterEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EntityDefinition } from "./entityRegistry.js";
import { cloneEntity, cloneSingleFile, cloneSourceFileNames } from "./cloneEntity.js";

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

const fakeClientEntityWithUrlFields: EntityDefinition = {
  ...fakeEntity,
  clearArraysOnClone: [
    "callbacks",
    "allowed_logout_urls",
    "allowed_origins",
    "web_origins",
  ],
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

const fakeSingletonEntity: EntityDefinition = {
  name: "settings",
  displayName: "Settings",
  isSingleton: true,
  get: async () => ({}),
  update: async (_api, _id, body) => body,
  fileName: () => "settings",
};

// Mirrors mfa/prompts-partials - a non-singleton with a synthetic identifierField, but no
// create() (and no delete() either, though that's not clone's concern) - its "id" is a fixed,
// structural value (which sub-resource, which prompt), not a server-assigned, tenant-specific one.
const fakeNoCreateEntity: EntityDefinition = {
  name: "mfa",
  displayName: "MFA",
  list: async () => [],
  get: async () => ({}),
  update: async (_api, _id, body) => body,
  identifierField: "id",
  fileName: (record) => String(record.id),
};

describe("cloneSingleFile", () => {
  let sourceDir: string;
  let destDir: string;

  afterEach(async () => {
    await rm(sourceDir, { recursive: true, force: true });
    await rm(destDir, { recursive: true, force: true });
  });

  it("copies the record to the destination tenant, stripping identifierField", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "My App.json"),
      JSON.stringify({ client_id: "abc123", name: "My App" })
    );

    const { filePath, placeholderNames } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeEntity,
      "My App"
    );

    expect(filePath).toBe(join(destDir, "clients", "My App.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ name: "My App" });
    expect(placeholderNames).toEqual(new Set());
  });

  it("leaves the source file untouched", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "My App.json"),
      JSON.stringify({ client_id: "abc123", name: "My App" })
    );

    await cloneSingleFile(sourceDir, destDir, fakeEntity, "My App");

    const sourceWritten = JSON.parse(
      await readFile(join(sourceDir, "clients", "My App.json"), "utf-8")
    );
    expect(sourceWritten).toEqual({ client_id: "abc123", name: "My App" });
  });

  it("carries a codeField entity's sidecar code.js over unchanged", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "My Action", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "My Action",
        code: "./actions/My Action/code.js",
      })
    );
    await writeFile(
      join(sourceDir, "actions", "My Action", "code.js"),
      "module.exports = () => {};"
    );

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeActionEntity,
      "My Action"
    );

    expect(filePath).toBe(join(destDir, "actions", "My Action", "metadata.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ name: "My Action" });
    expect(
      await readFile(join(destDir, "actions", "My Action", "code.js"), "utf-8")
    ).toBe("module.exports = () => {};");
  });

  it("clears clearArraysOnClone fields instead of carrying stale URLs over", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "My App.json"),
      JSON.stringify({
        client_id: "abc123",
        name: "My App",
        callbacks: ["http://localhost:3000/callback/abc123"],
        allowed_logout_urls: ["http://localhost:3000"],
        allowed_origins: ["http://localhost:3000"],
      })
    );

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeClientEntityWithUrlFields,
      "My App"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      name: "My App",
      callbacks: [],
      allowed_logout_urls: [],
      allowed_origins: [],
    });
  });

  it("drops module_version_number from an action's modules[] entries - tenant-specific, resolved fresh on push instead", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "My Action", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "My Action",
        code: "./actions/My Action/code.js",
        modules: [{ module_name: "ara-utils", module_version_number: 3 }],
      })
    );
    await writeFile(
      join(sourceDir, "actions", "My Action", "code.js"),
      "module.exports = () => {};"
    );

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeActionEntity,
      "My Action"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written.modules).toEqual([{ module_name: "ara-utils" }]);
  });

  it("leaves another entity's array fields alone - module_version_number stripping is scoped to actions", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "My App.json"),
      JSON.stringify({
        client_id: "abc123",
        name: "My App",
        modules: [{ module_name: "ara-utils", module_version_number: 3 }],
      })
    );

    const { filePath } = await cloneSingleFile(sourceDir, destDir, fakeEntity, "My App");

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written.modules).toEqual([
      { module_name: "ara-utils", module_version_number: 3 },
    ]);
  });

  it("leaves a clearArraysOnClone field alone when the record never had it", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "M2M App.json"),
      JSON.stringify({
        client_id: "abc123",
        name: "M2M App",
        app_type: "non_interactive",
      })
    );

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeClientEntityWithUrlFields,
      "M2M App"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ name: "M2M App", app_type: "non_interactive" });
  });

  it("is a no-op for identifierField when the source record doesn't have one", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "New App.json"),
      JSON.stringify({ name: "New App" })
    );

    const { filePath } = await cloneSingleFile(sourceDir, destDir, fakeEntity, "New App");

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ name: "New App" });
  });

  it("surfaces every ##NAME## placeholder found in the cloned record", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "My Action", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "My Action",
        code: "./actions/My Action/code.js",
        secrets: [{ name: "MGMT_CLIENT_SECRET", value: "##MGMT_CLIENT_SECRET##" }],
      })
    );
    await writeFile(join(sourceDir, "actions", "My Action", "code.js"), "");

    const { placeholderNames } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeActionEntity,
      "My Action"
    );

    expect(placeholderNames).toEqual(new Set(["MGMT_CLIENT_SECRET"]));
  });

  it("copies a ##NAME## placeholder over as-is, never resolving it", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "My Action", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "My Action",
        code: "./actions/My Action/code.js",
        secrets: [{ name: "MGMT_CLIENT_SECRET", value: "##MGMT_CLIENT_SECRET##" }],
      })
    );
    await writeFile(join(sourceDir, "actions", "My Action", "code.js"), "");

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeActionEntity,
      "My Action"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written.secrets).toEqual([
      { name: "MGMT_CLIENT_SECRET", value: "##MGMT_CLIENT_SECRET##" },
    ]);
  });

  it("reads a legacy auth0-deploy-cli-format source (flat <name>.json + <name>/code.js) and writes the current metadata.json layout", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "actions", "Post Login"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "Post Login.json"),
      JSON.stringify({
        id: "ac79d534-660f-4013-b9cc-e28f45fad755",
        name: "Post Login",
        code: "./actions/Post Login/code.js",
        status: "built",
      })
    );
    await writeFile(
      join(sourceDir, "actions", "Post Login", "code.js"),
      "module.exports = () => {};"
    );

    const { filePath, placeholderNames } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeActionEntity,
      "Post Login"
    );

    expect(filePath).toBe(join(destDir, "actions", "Post Login", "metadata.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ name: "Post Login", status: "built" });
    expect(
      await readFile(join(destDir, "actions", "Post Login", "code.js"), "utf-8")
    ).toBe("module.exports = () => {};");
    expect(placeholderNames).toEqual(new Set());
  });

  it("prefers the current metadata.json layout when both it and a legacy flat .json exist", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "actions", "Post Login"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "Post Login", "metadata.json"),
      JSON.stringify({
        id: "abc123",
        name: "Post Login",
        code: "./actions/Post Login/code.js",
      })
    );
    await writeFile(join(sourceDir, "actions", "Post Login", "code.js"), "current code");
    await writeFile(
      join(sourceDir, "actions", "Post Login.json"),
      JSON.stringify({
        id: "abc123",
        name: "Post Login",
        code: "./actions/Post Login/code.js",
        stale: "leftover flat file from before the metadata.json migration",
      })
    );

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeActionEntity,
      "Post Login"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written.stale).toBeUndefined();
    expect(
      await readFile(join(destDir, "actions", "Post Login", "code.js"), "utf-8")
    ).toBe("current code");
  });
});

describe("cloneSourceFileNames", () => {
  let sourceDir: string;

  afterEach(async () => {
    await rm(sourceDir, { recursive: true, force: true });
  });

  it("includes a legacy-format record's name alongside current-format ones", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    await mkdir(join(sourceDir, "actions", "Post Login"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "Post Login.json"),
      JSON.stringify({
        id: "abc123",
        name: "Post Login",
        code: "./actions/Post Login/code.js",
      })
    );
    await writeFile(join(sourceDir, "actions", "Post Login", "code.js"), "");
    await mkdir(join(sourceDir, "actions", "Pre Registration"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "Pre Registration", "metadata.json"),
      JSON.stringify({ id: "def456", name: "Pre Registration" })
    );

    expect((await cloneSourceFileNames(sourceDir, fakeActionEntity)).sort()).toEqual(
      ["Post Login", "Pre Registration"].sort()
    );
  });

  it("doesn't list a legacy name twice when it somehow matches a current-format name", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    await mkdir(join(sourceDir, "actions", "Post Login"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "Post Login", "metadata.json"),
      JSON.stringify({ id: "abc123", name: "Post Login" })
    );
    await writeFile(
      join(sourceDir, "actions", "Post Login.json"),
      JSON.stringify({ id: "abc123", name: "Post Login", code: "stale-leftover" })
    );

    expect(await cloneSourceFileNames(sourceDir, fakeActionEntity)).toEqual([
      "Post Login",
    ]);
  });

  it("falls back to localFileNames behavior for an entity with no codeField", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "My App.json"),
      JSON.stringify({ client_id: "abc123", name: "My App" })
    );

    expect(await cloneSourceFileNames(sourceDir, fakeEntity)).toEqual(["My App"]);
  });
});

describe("cloneEntity", () => {
  let sourceDir: string;
  let destDir: string;

  afterEach(async () => {
    await rm(sourceDir, { recursive: true, force: true });
    await rm(destDir, { recursive: true, force: true });
  });

  it("clones every local file this entity type has in the source tenant", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "clients"), { recursive: true });
    await writeFile(
      join(sourceDir, "clients", "My App.json"),
      JSON.stringify({ client_id: "abc123", name: "My App" })
    );
    await writeFile(
      join(sourceDir, "clients", "Other App.json"),
      JSON.stringify({ client_id: "def456", name: "Other App" })
    );

    const cloned = await cloneEntity(sourceDir, destDir, fakeEntity);

    expect(cloned.map((file) => file.filePath).sort()).toEqual(
      [
        join(destDir, "clients", "My App.json"),
        join(destDir, "clients", "Other App.json"),
      ].sort()
    );
  });

  it("clones nothing when the source tenant has no local files for this entity", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));

    expect(await cloneEntity(sourceDir, destDir, fakeEntity)).toEqual([]);
  });

  it("clones a legacy-format record alongside a current-format one, both landing in the current layout", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "actions", "Post Login"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "Post Login.json"),
      JSON.stringify({
        id: "abc123",
        name: "Post Login",
        code: "./actions/Post Login/code.js",
      })
    );
    await writeFile(join(sourceDir, "actions", "Post Login", "code.js"), "legacy code");
    await mkdir(join(sourceDir, "actions", "Pre Registration"), { recursive: true });
    await writeFile(
      join(sourceDir, "actions", "Pre Registration", "metadata.json"),
      JSON.stringify({
        id: "def456",
        name: "Pre Registration",
        code: "./actions/Pre Registration/code.js",
      })
    );
    await writeFile(
      join(sourceDir, "actions", "Pre Registration", "code.js"),
      "current code"
    );

    const cloned = await cloneEntity(sourceDir, destDir, fakeActionEntity);

    expect(cloned.map((file) => file.filePath).sort()).toEqual(
      [
        join(destDir, "actions", "Post Login", "metadata.json"),
        join(destDir, "actions", "Pre Registration", "metadata.json"),
      ].sort()
    );
    expect(
      await readFile(join(destDir, "actions", "Post Login", "code.js"), "utf-8")
    ).toBe("legacy code");
  });
});

describe("cloneSingleFile with a singleton entity", () => {
  let sourceDir: string;
  let destDir: string;

  afterEach(async () => {
    await rm(sourceDir, { recursive: true, force: true });
    await rm(destDir, { recursive: true, force: true });
  });

  it("copies the record as-is - there's no identifierField to strip", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "settings"), { recursive: true });
    await writeFile(
      join(sourceDir, "settings", "settings.json"),
      JSON.stringify({ friendly_name: "Apivant" })
    );

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeSingletonEntity,
      "settings"
    );

    expect(filePath).toBe(join(destDir, "settings", "settings.json"));
    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({ friendly_name: "Apivant" });
  });
});

describe("cloneSingleFile with an entity that has no create()", () => {
  let sourceDir: string;
  let destDir: string;

  afterEach(async () => {
    await rm(sourceDir, { recursive: true, force: true });
    await rm(destDir, { recursive: true, force: true });
  });

  it("keeps identifierField instead of stripping it - there's no create() to ever refill it", async () => {
    sourceDir = await mkdtemp(join(tmpdir(), "clone-source-"));
    destDir = await mkdtemp(join(tmpdir(), "clone-dest-"));
    await mkdir(join(sourceDir, "mfa"), { recursive: true });
    await writeFile(
      join(sourceDir, "mfa", "settings.json"),
      JSON.stringify({ id: "settings", mfa_session_inactivity_timeout: 3600 })
    );

    const { filePath } = await cloneSingleFile(
      sourceDir,
      destDir,
      fakeNoCreateEntity,
      "settings"
    );

    const written = JSON.parse(await readFile(filePath, "utf-8"));
    expect(written).toEqual({
      id: "settings",
      mfa_session_inactivity_timeout: 3600,
    });
  });
});
