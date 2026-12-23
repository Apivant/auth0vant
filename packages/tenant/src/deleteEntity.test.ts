import { afterEach, describe, expect, it } from "vitest";
import { access, mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "./entityRegistry.js";
import {
  canDeleteEntity,
  deleteRemoteRecords,
  deleteSingleFile,
  planRemoteDeletion,
} from "./deleteEntity.js";

const fakeClients: Record<string, unknown>[] = [
  { client_id: "abc123", name: "My App" },
  { client_id: "def456", name: "Orphaned App" },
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

const fakeSingletonEntity: EntityDefinition = {
  name: "settings",
  displayName: "Settings",
  isSingleton: true,
  get: async () => ({}),
  update: async (_api, _id, body) => body,
  fileName: () => "settings",
};

// Mirrors prompts-partials - no real delete() endpoint, "removing" a record is pushing blank
// content instead.
const fakeBlankableEntity: EntityDefinition = {
  name: "prompts-partials",
  displayName: "Prompts Partials",
  list: async () => [],
  get: async () => ({}),
  update: async (_api, _id, body) => body,
  identifierField: "id",
  fileName: (record) => String(record.id),
};

// Mirrors mfa - no delete() and no deleteByBlanking either; nothing this can ever do remotely.
const fakeUndeletableEntity: EntityDefinition = {
  name: "mfa",
  displayName: "MFA",
  list: async () => [],
  get: async () => ({}),
  update: async (_api, _id, body) => body,
  identifierField: "id",
  fileName: (record) => String(record.id),
};

// No live triggers to unbind from in these tests - deleteSingleFile/deleteRemoteRecords only ever
// reaches api.triggers at all for an "actions" entity (see unbindIfAction).
const fakeApi = {
  triggers: { listTriggers: async () => [] },
} as unknown as Auth0ManagementApiClient;

async function writeLocalFile(
  dir: string,
  fileName: string,
  record: Record<string, unknown>
): Promise<void> {
  await mkdir(join(dir, "clients"), { recursive: true });
  await writeFile(join(dir, "clients", `${fileName}.json`), JSON.stringify(record));
}

describe("canDeleteEntity", () => {
  it("is true for an entity with a real delete()", () => {
    expect(canDeleteEntity(fakeEntity)).toBe(true);
  });

  it("is true for an entity with only deleteByBlanking", () => {
    expect(
      canDeleteEntity({ ...fakeBlankableEntity, deleteByBlanking: async () => {} })
    ).toBe(true);
  });

  it("is false for an entity with neither", () => {
    expect(canDeleteEntity(fakeUndeletableEntity)).toBe(false);
  });

  it(
    "is false for a singleton with no delete() of its own (settings, pages) - " +
      "its local file would just reappear unchanged on the next pull",
    () => {
      expect(canDeleteEntity(fakeSingletonEntity)).toBe(false);
    }
  );

  it(
    "is true for a singleton with a real delete() of its own " +
      "(email-provider, phone-provider, branding-ulp)",
    () => {
      expect(canDeleteEntity({ ...fakeSingletonEntity, delete: async () => {} })).toBe(
        true
      );
    }
  );
});

describe("planRemoteDeletion", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("finds remote records with no local file", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });

    const plan = await planRemoteDeletion(fakeApi, dir, fakeEntity);

    expect(plan.orphanedRemoteRecords).toEqual([{ id: "def456", label: "Orphaned App" }]);
    expect(plan.localOnlyFileNames).toEqual([]);
  });

  it("reports a local file whose id isn't live as localOnlyFileNames, without deleting it", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });
    await writeLocalFile(dir, "Already Gone", {
      client_id: "zzz999",
      name: "Already Gone",
    });

    const plan = await planRemoteDeletion(fakeApi, dir, fakeEntity);

    expect(plan.localOnlyFileNames).toEqual(["Already Gone"]);
    await expect(
      access(join(dir, "clients", "Already Gone.json"))
    ).resolves.toBeUndefined();
  });

  it("leaves a local file with no identifierField out of both lists", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "New App", { name: "New App" });

    const plan = await planRemoteDeletion(fakeApi, dir, fakeEntity);

    expect(plan.orphanedRemoteRecords).toEqual([
      { id: "abc123", label: "My App" },
      { id: "def456", label: "Orphaned App" },
    ]);
    expect(plan.localOnlyFileNames).toEqual([]);
  });

  it("finds nothing orphaned when every remote record already has a local file", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });
    await writeLocalFile(dir, "Orphaned App", {
      client_id: "def456",
      name: "Orphaned App",
    });

    const plan = await planRemoteDeletion(fakeApi, dir, fakeEntity);

    expect(plan.orphanedRemoteRecords).toEqual([]);
    expect(plan.localOnlyFileNames).toEqual([]);
  });

  it("refuses a singleton - there's no list() to diff against", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));

    await expect(planRemoteDeletion(fakeApi, dir, fakeSingletonEntity)).rejects.toThrow(
      /singleton/
    );
  });
});

describe("deleteRemoteRecords", () => {
  it("deletes every given record and returns their ids", async () => {
    const deletedCalls: string[] = [];
    const entity: EntityDefinition = {
      ...fakeEntity,
      delete: async (_api, id) => {
        deletedCalls.push(id);
      },
    };

    const result = await deleteRemoteRecords(fakeApi, "unused", entity, [
      { id: "abc123", label: "My App" },
      { id: "def456", label: "Orphaned App" },
    ]);

    expect(result).toEqual(["abc123", "def456"]);
    expect(deletedCalls).toEqual(["abc123", "def456"]);
  });

  it("swallows a 404 instead of erroring the rest of the batch", async () => {
    const entity: EntityDefinition = {
      ...fakeEntity,
      delete: async (_api, id) => {
        if (id === "def456") {
          throw new ManagementApiError(404, "/clients/def456", "Not Found");
        }
      },
    };

    const result = await deleteRemoteRecords(fakeApi, "unused", entity, [
      { id: "abc123", label: "My App" },
      { id: "def456", label: "Orphaned App" },
    ]);

    expect(result).toEqual(["abc123", "def456"]);
  });

  it("doesn't swallow an error that isn't a 404", async () => {
    const entity: EntityDefinition = {
      ...fakeEntity,
      delete: async () => {
        throw new ManagementApiError(500, "/clients/abc123", "Internal Server Error");
      },
    };

    await expect(
      deleteRemoteRecords(fakeApi, "unused", entity, [{ id: "abc123", label: "My App" }])
    ).rejects.toThrow(/500/);
  });

  it("calls deleteByBlanking instead, for an entity with no real delete()", async () => {
    const blankedCalls: string[] = [];
    const entity: EntityDefinition = {
      ...fakeBlankableEntity,
      deleteByBlanking: async (_api, id) => {
        blankedCalls.push(id);
      },
    };

    const result = await deleteRemoteRecords(fakeApi, "unused", entity, [
      { id: "login", label: "login" },
    ]);

    expect(result).toEqual(["login"]);
    expect(blankedCalls).toEqual(["login"]);
  });

  it("throws clearly for an entity with neither delete nor deleteByBlanking", async () => {
    await expect(
      deleteRemoteRecords(fakeApi, "unused", fakeUndeletableEntity, [
        { id: "settings", label: "settings" },
      ])
    ).rejects.toThrow(/no way to remove/);
  });
});

describe("deleteSingleFile", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("deletes the remote record and removes the local file", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });
    let deletedId: string | undefined;
    const entity: EntityDefinition = {
      ...fakeEntity,
      delete: async (_api, id) => {
        deletedId = id;
      },
    };

    await deleteSingleFile(fakeApi, dir, entity, "My App");

    expect(deletedId).toBe("abc123");
    await expect(access(join(dir, "clients", "My App.json"))).rejects.toThrow();
  });

  it("only removes the local file when it has no identifierField yet", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "New App", { name: "New App" });
    let deleteCalled = false;
    const entity: EntityDefinition = {
      ...fakeEntity,
      delete: async () => {
        deleteCalled = true;
      },
    };

    await deleteSingleFile(fakeApi, dir, entity, "New App");

    expect(deleteCalled).toBe(false);
    await expect(access(join(dir, "clients", "New App.json"))).rejects.toThrow();
  });

  it("removes the local file even when the remote record is already gone (404)", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "Gone App", { client_id: "zzz999", name: "Gone App" });
    const entity: EntityDefinition = {
      ...fakeEntity,
      delete: async () => {
        throw new ManagementApiError(404, "/clients/zzz999", "Not Found");
      },
    };

    await deleteSingleFile(fakeApi, dir, entity, "Gone App");

    await expect(access(join(dir, "clients", "Gone App.json"))).rejects.toThrow();
  });

  it("doesn't swallow a remote delete error that isn't a 404", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });
    const entity: EntityDefinition = {
      ...fakeEntity,
      delete: async () => {
        throw new ManagementApiError(500, "/clients/abc123", "Internal Server Error");
      },
    };

    await expect(deleteSingleFile(fakeApi, dir, entity, "My App")).rejects.toThrow(/500/);
    await expect(access(join(dir, "clients", "My App.json"))).resolves.toBeUndefined();
  });

  it("removes the whole record directory for a codeField entity", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await mkdir(join(dir, "actions", "My Action"), { recursive: true });
    await writeFile(
      join(dir, "actions", "My Action", "metadata.json"),
      JSON.stringify({ id: "abc123", name: "My Action" })
    );
    await writeFile(join(dir, "actions", "My Action", "code.js"), "");
    const actionEntity: EntityDefinition = {
      ...fakeEntity,
      name: "actions",
      identifierField: "id",
      codeField: "code",
    };

    await deleteSingleFile(fakeApi, dir, actionEntity, "My Action");

    await expect(access(join(dir, "actions", "My Action"))).rejects.toThrow();
  });

  it("only ever removes the local file for a singleton - nothing remote can be deleted", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await mkdir(join(dir, "settings"), { recursive: true });
    await writeFile(
      join(dir, "settings", "settings.json"),
      JSON.stringify({ friendly_name: "Apivant" })
    );

    await deleteSingleFile(fakeApi, dir, fakeSingletonEntity, "settings");

    await expect(access(join(dir, "settings", "settings.json"))).rejects.toThrow();
  });

  it("calls the real delete() for a singleton that has one (email-provider), unlike every other singleton", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await mkdir(join(dir, "email-provider"), { recursive: true });
    await writeFile(
      join(dir, "email-provider", "provider.json"),
      JSON.stringify({ name: "smtp" })
    );
    let deleteCalledWithId: string | undefined;
    const entity: EntityDefinition = {
      ...fakeSingletonEntity,
      name: "email-provider",
      delete: async (_api, id) => {
        deleteCalledWithId = id;
      },
    };

    await deleteSingleFile(fakeApi, dir, entity, "provider");

    expect(deleteCalledWithId).toBe("");
    await expect(access(join(dir, "email-provider", "provider.json"))).rejects.toThrow();
  });

  it("pushes blank content via deleteByBlanking, then removes the local file", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await mkdir(join(dir, "prompts-partials", "login", "login"), { recursive: true });
    await writeFile(
      join(dir, "prompts-partials", "login", "metadata.json"),
      JSON.stringify({ id: "login" })
    );
    await writeFile(
      join(dir, "prompts-partials", "login", "login", "form-content-end.liquid"),
      "{{ a }}"
    );
    let blankedId: string | undefined;
    const entity: EntityDefinition = {
      ...fakeBlankableEntity,
      nestedCodeFields: true,
      codeFileExtension: ".liquid",
      deleteByBlanking: async (_api, id) => {
        blankedId = id;
      },
    };

    await deleteSingleFile(fakeApi, dir, entity, "login");

    expect(blankedId).toBe("login");
    await expect(access(join(dir, "prompts-partials", "login"))).rejects.toThrow();
  });

  it("only removes the local file for an entity with neither delete nor deleteByBlanking", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await mkdir(join(dir, "mfa"), { recursive: true });
    await writeFile(
      join(dir, "mfa", "settings.json"),
      JSON.stringify({ id: "settings", mfa_session_inactivity_timeout: 3600 })
    );

    await deleteSingleFile(fakeApi, dir, fakeUndeletableEntity, "settings");

    await expect(access(join(dir, "mfa", "settings.json"))).rejects.toThrow();
  });
});

// Exercises assertNoFlowReferencesConnection (a deleteEntity.ts-internal helper, same shape as
// unbindIfAction) through both of its real call sites - findEntityDefinition("flows") resolves
// against the real entityRegistry.ts, so these write real tenants/<tenant>/flows/*.json files
// rather than mocking that lookup.
describe("flow-vault-connections delete guard", () => {
  let dir: string;

  const fakeVaultConnectionEntity: EntityDefinition = {
    name: "flow-vault-connections",
    displayName: "Vault Connections",
    list: async () => [],
    get: async () => ({}),
    delete: async () => {},
    identifierField: "id",
    fileName: (record) => String(record.name),
  };

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function writeLocalFlow(
    tenantDir: string,
    name: string,
    record: Record<string, unknown>
  ): Promise<void> {
    await mkdir(join(tenantDir, "flows"), { recursive: true });
    await writeFile(join(tenantDir, "flows", `${name}.json`), JSON.stringify(record));
  }

  async function writeLocalVaultConnection(
    tenantDir: string,
    name: string,
    record: Record<string, unknown>
  ): Promise<void> {
    await mkdir(join(tenantDir, "flow-vault-connections"), { recursive: true });
    await writeFile(
      join(tenantDir, "flow-vault-connections", `${name}.json`),
      JSON.stringify(record)
    );
  }

  it("deleteSingleFile refuses to delete a connection a local flow still references", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalVaultConnection(dir, "My Connection", {
      id: "con_123",
      name: "My Connection",
      app_id: "SLACK",
    });
    await writeLocalFlow(dir, "My Flow", {
      id: "fl_1",
      name: "My Flow",
      actions: [{ id: "a1", params: { connection_id: "con_123" } }],
    });

    await expect(
      deleteSingleFile(fakeApi, dir, fakeVaultConnectionEntity, "My Connection")
    ).rejects.toThrow(/still referenced by 1 local flow.*My Flow/s);
  });

  it("deleteSingleFile allows deleting a connection no local flow references", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalVaultConnection(dir, "My Connection", {
      id: "con_123",
      name: "My Connection",
      app_id: "SLACK",
    });
    await writeLocalFlow(dir, "My Flow", {
      id: "fl_1",
      name: "My Flow",
      actions: [{ id: "a1", params: { connection_id: "con_999" } }],
    });

    await deleteSingleFile(fakeApi, dir, fakeVaultConnectionEntity, "My Connection");

    await expect(
      access(join(dir, "flow-vault-connections", "My Connection.json"))
    ).rejects.toThrow();
  });

  it("deleteRemoteRecords refuses an orphaned connection a local flow still references", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFlow(dir, "My Flow", {
      id: "fl_1",
      name: "My Flow",
      actions: [{ id: "a1", params: { connection_id: "con_123" } }],
    });

    await expect(
      deleteRemoteRecords(fakeApi, dir, fakeVaultConnectionEntity, [
        { id: "con_123", label: "My Connection" },
      ])
    ).rejects.toThrow(/still referenced by 1 local flow.*My Flow/s);
  });

  it("doesn't check flows at all for a different entity type", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFlow(dir, "My Flow", {
      id: "fl_1",
      name: "My Flow",
      actions: [{ id: "a1", params: { connection_id: "abc123" } }],
    });
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });

    await deleteSingleFile(fakeApi, dir, fakeEntity, "My App");

    await expect(access(join(dir, "clients", "My App.json"))).rejects.toThrow();
  });
});

// Exercises assertNoFormReferencesFlow - the mirror image of the flow-vault-connections guard
// above, one entity higher up (forms reference flows by flow_id, same as flows reference vault
// connections by connection_id).
describe("flows delete guard", () => {
  let dir: string;

  const fakeFlowEntity: EntityDefinition = {
    name: "flows",
    displayName: "Flows",
    list: async () => [],
    get: async () => ({}),
    delete: async () => {},
    identifierField: "id",
    fileName: (record) => String(record.name),
  };

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function writeLocalForm(
    tenantDir: string,
    name: string,
    record: Record<string, unknown>
  ): Promise<void> {
    await mkdir(join(tenantDir, "forms"), { recursive: true });
    await writeFile(join(tenantDir, "forms", `${name}.json`), JSON.stringify(record));
  }

  async function writeLocalFlowRecord(
    tenantDir: string,
    name: string,
    record: Record<string, unknown>
  ): Promise<void> {
    await mkdir(join(tenantDir, "flows"), { recursive: true });
    await writeFile(join(tenantDir, "flows", `${name}.json`), JSON.stringify(record));
  }

  it("deleteSingleFile refuses to delete a flow a local form still references", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFlowRecord(dir, "My Flow", { id: "fl_123", name: "My Flow" });
    await writeLocalForm(dir, "My Form", {
      id: "fm_1",
      name: "My Form",
      nodes: [{ id: "n1", config: { flow_id: "fl_123" } }],
    });

    await expect(
      deleteSingleFile(fakeApi, dir, fakeFlowEntity, "My Flow")
    ).rejects.toThrow(/still referenced by 1 local form.*My Form/s);
  });

  it("deleteSingleFile allows deleting a flow no local form references", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalFlowRecord(dir, "My Flow", { id: "fl_123", name: "My Flow" });
    await writeLocalForm(dir, "My Form", {
      id: "fm_1",
      name: "My Form",
      nodes: [{ id: "n1", config: { flow_id: "fl_999" } }],
    });

    await deleteSingleFile(fakeApi, dir, fakeFlowEntity, "My Flow");

    await expect(access(join(dir, "flows", "My Flow.json"))).rejects.toThrow();
  });

  it("deleteRemoteRecords refuses an orphaned flow a local form still references", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalForm(dir, "My Form", {
      id: "fm_1",
      name: "My Form",
      nodes: [{ id: "n1", config: { flow_id: "fl_123" } }],
    });

    await expect(
      deleteRemoteRecords(fakeApi, dir, fakeFlowEntity, [
        { id: "fl_123", label: "My Flow" },
      ])
    ).rejects.toThrow(/still referenced by 1 local form.*My Form/s);
  });

  it("doesn't check forms at all for a different entity type", async () => {
    dir = await mkdtemp(join(tmpdir(), "delete-test-"));
    await writeLocalForm(dir, "My Form", {
      id: "fm_1",
      name: "My Form",
      nodes: [{ id: "n1", config: { flow_id: "abc123" } }],
    });
    await writeLocalFile(dir, "My App", { client_id: "abc123", name: "My App" });

    await deleteSingleFile(fakeApi, dir, fakeEntity, "My App");

    await expect(access(join(dir, "clients", "My App.json"))).rejects.toThrow();
  });
});
