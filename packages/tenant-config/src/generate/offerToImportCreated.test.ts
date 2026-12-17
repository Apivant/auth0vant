import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import type { EntityDefinition } from "../entityRegistry.js";
import { bootstrapTenant } from "../bootstrapTenant.js";
import { runImportPreflightChecks } from "../importPreflight.js";
import { importSingleFile } from "../pushEntity.js";
import { offerToImportCreated } from "./offerToImportCreated.js";

vi.mock("../bootstrapTenant.js", () => ({
  bootstrapTenant: vi.fn(),
}));
vi.mock("../pushEntity.js", () => ({
  importSingleFile: vi.fn(),
}));
// This file is about offerToImportCreated's own orchestration (confirm/bootstrap/import
// sequencing) - the preflight check's own logic (secret scaffolding, env-var completeness) has
// its own dedicated test file (importPreflight.test.ts), so it's mocked here rather than driven
// through real local files.
vi.mock("../importPreflight.js", () => ({
  runImportPreflightChecks: vi.fn(),
}));

const mockBootstrapTenant = vi.mocked(bootstrapTenant);
const mockImportSingleFile = vi.mocked(importSingleFile);
const mockRunImportPreflightChecks = vi.mocked(runImportPreflightChecks);

const fakeApi = { request: vi.fn() } as never;

function creatableEntity(name: string): EntityDefinition {
  return {
    name,
    displayName: name,
    get: vi.fn(),
    create: vi.fn(),
    identifierField: "id",
    fileName: () => "unused",
  } as unknown as EntityDefinition;
}

function nonCreatableEntity(name: string): EntityDefinition {
  return {
    name,
    displayName: name,
    get: vi.fn(),
    isSingleton: true,
    fileName: () => "unused",
  } as unknown as EntityDefinition;
}

function fakePrompts(confirmed = true): PromptSession {
  return { confirm: vi.fn().mockResolvedValue(confirmed) } as unknown as PromptSession;
}

describe("offerToImportCreated", () => {
  beforeEach(() => {
    mockRunImportPreflightChecks.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does nothing, and never authenticates, when nothing created is importable", async () => {
    const entity = nonCreatableEntity("pages");

    await offerToImportCreated(
      "/root",
      "my-tenant",
      "/tenants/my-tenant",
      fakePrompts(),
      [{ entity, baseFileName: "error-page" }]
    );

    expect(mockBootstrapTenant).not.toHaveBeenCalled();
  });

  it("skips entries whose entity has no create(), even alongside an importable one", async () => {
    const importable = creatableEntity("actions");
    const notImportable = nonCreatableEntity("pages");
    mockBootstrapTenant.mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: "/tenants/my-tenant",
      api: fakeApi,
    });
    mockImportSingleFile.mockResolvedValue({
      filePath: "/tenants/my-tenant/actions/x.json",
    });
    const prompts = fakePrompts(true);

    await offerToImportCreated("/root", "my-tenant", "/tenants/my-tenant", prompts, [
      { entity: notImportable, baseFileName: "error-page" },
      { entity: importable, baseFileName: "My Action" },
    ]);

    expect(prompts.confirm).toHaveBeenCalledTimes(1);
    expect(prompts.confirm).toHaveBeenCalledWith('Import "actions/My Action" now?');
    expect(mockImportSingleFile).toHaveBeenCalledWith(
      fakeApi,
      "/tenants/my-tenant",
      importable,
      "My Action"
    );
  });

  it("skips importing, and never authenticates, when the pre-flight check fails", async () => {
    const entity = creatableEntity("actions");
    mockRunImportPreflightChecks.mockResolvedValue(false);

    await offerToImportCreated(
      "/root",
      "my-tenant",
      "/tenants/my-tenant",
      fakePrompts(true),
      [{ entity, baseFileName: "My Action" }]
    );

    expect(mockRunImportPreflightChecks).toHaveBeenCalledWith(
      expect.anything(),
      "/tenants/my-tenant",
      "my-tenant",
      entity,
      "My Action",
      false
    );
    expect(mockBootstrapTenant).not.toHaveBeenCalled();
    expect(mockImportSingleFile).not.toHaveBeenCalled();
  });

  it("passes autoConfirm through to runImportPreflightChecks as autoDecline", async () => {
    const entity = creatableEntity("actions");
    mockBootstrapTenant.mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: "/tenants/my-tenant",
      api: fakeApi,
    });
    mockImportSingleFile.mockResolvedValue({
      filePath: "/tenants/my-tenant/actions/x.json",
    });

    await offerToImportCreated(
      "/root",
      "my-tenant",
      "/tenants/my-tenant",
      fakePrompts(false),
      [{ entity, baseFileName: "My Action" }],
      true
    );

    expect(mockRunImportPreflightChecks).toHaveBeenCalledWith(
      expect.anything(),
      "/tenants/my-tenant",
      "my-tenant",
      entity,
      "My Action",
      true
    );
  });

  it("skips importing when the user declines", async () => {
    const entity = creatableEntity("actions");
    const prompts = fakePrompts(false);

    await offerToImportCreated("/root", "my-tenant", "/tenants/my-tenant", prompts, [
      { entity, baseFileName: "My Action" },
    ]);

    expect(mockBootstrapTenant).not.toHaveBeenCalled();
    expect(mockImportSingleFile).not.toHaveBeenCalled();
  });

  it("bootstraps with requireWriteAccess, lazily, only once confirmed", async () => {
    const entity = creatableEntity("actions");
    mockBootstrapTenant.mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: "/tenants/my-tenant",
      api: fakeApi,
    });
    mockImportSingleFile.mockResolvedValue({
      filePath: "/tenants/my-tenant/actions/x.json",
    });

    await offerToImportCreated(
      "/root",
      "my-tenant",
      "/tenants/my-tenant",
      fakePrompts(true),
      [{ entity, baseFileName: "My Action" }]
    );

    expect(mockBootstrapTenant).toHaveBeenCalledWith(
      "/root",
      expect.anything(),
      "my-tenant",
      { requireWriteAccess: true }
    );
  });

  it("re-authenticates only once across multiple confirmed imports in the same run", async () => {
    const first = creatableEntity("actions");
    const second = creatableEntity("action-modules");
    mockBootstrapTenant.mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: "/tenants/my-tenant",
      api: fakeApi,
    });
    mockImportSingleFile.mockResolvedValue({ filePath: "/tenants/my-tenant/x.json" });

    await offerToImportCreated(
      "/root",
      "my-tenant",
      "/tenants/my-tenant",
      fakePrompts(true),
      [
        { entity: first, baseFileName: "My Action" },
        { entity: second, baseFileName: "my-module" },
      ]
    );

    expect(mockBootstrapTenant).toHaveBeenCalledTimes(1);
    expect(mockImportSingleFile).toHaveBeenCalledTimes(2);
  });

  it("never prompts, and imports everything importable automatically, when autoConfirm is true (--import)", async () => {
    const entity = creatableEntity("actions");
    mockBootstrapTenant.mockResolvedValue({
      tenantName: "my-tenant",
      tenantDir: "/tenants/my-tenant",
      api: fakeApi,
    });
    mockImportSingleFile.mockResolvedValue({
      filePath: "/tenants/my-tenant/actions/x.json",
    });
    const prompts = fakePrompts(false);

    await offerToImportCreated(
      "/root",
      "my-tenant",
      "/tenants/my-tenant",
      prompts,
      [{ entity, baseFileName: "My Action" }],
      true
    );

    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(mockImportSingleFile).toHaveBeenCalledWith(
      fakeApi,
      "/tenants/my-tenant",
      entity,
      "My Action"
    );
  });
});
