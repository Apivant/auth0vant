import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { readAllTenantEnvValues } from "auth0vant/packages/core/src/index.js";
import type { EntityDefinition } from "./entityRegistry.js";
import { readEntityRecord } from "./localEntityFiles.js";
import {
  checkPlaceholderEnvValues,
  offerToScaffoldBlankSecrets,
  runImportPreflightChecks,
} from "./importPreflight.js";

const actionsEntity: EntityDefinition = {
  name: "actions",
  displayName: "Actions",
  get: async () => ({}),
  create: async () => ({}),
  update: async () => ({}),
  identifierField: "id",
  codeField: "code",
  hasSecrets: true,
  fileName: (record) => String(record.name),
};

const noSecretsEntity: EntityDefinition = {
  ...actionsEntity,
  name: "resource-servers",
  hasSecrets: undefined,
};

async function writeActionMetadata(
  dir: string,
  baseFileName: string,
  record: Record<string, unknown>
): Promise<void> {
  await mkdir(join(dir, "actions", baseFileName), { recursive: true });
  await writeFile(
    join(dir, "actions", baseFileName, "metadata.json"),
    JSON.stringify(record)
  );
}

function fakePrompts(confirmed: boolean, textInput = ""): PromptSession {
  return {
    confirm: vi.fn().mockResolvedValue(confirmed),
    text: vi.fn().mockResolvedValue(textInput),
  } as unknown as PromptSession;
}

describe("offerToScaffoldBlankSecrets", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("does nothing for an entity without hasSecrets", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "API_KEY" }],
    });
    const prompts = fakePrompts(true);

    await offerToScaffoldBlankSecrets(prompts, dir, noSecretsEntity, "My Action");

    expect(prompts.confirm).not.toHaveBeenCalled();
  });

  it("does nothing when secrets isn't an array", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", { name: "My Action" });
    const prompts = fakePrompts(true);

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action");

    expect(prompts.confirm).not.toHaveBeenCalled();
  });

  it("skips a secret that already has a real value", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "API_KEY", value: "sk_live_abc" }],
    });
    const prompts = fakePrompts(true);

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action");

    expect(prompts.confirm).not.toHaveBeenCalled();
  });

  it("skips a secret that's already a ##PLACEHOLDER##", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "API_KEY", value: "##API_KEY##" }],
    });
    const prompts = fakePrompts(true);

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action");

    expect(prompts.confirm).not.toHaveBeenCalled();
  });

  it("offers to scaffold a placeholder for a secret with no value, and writes it when confirmed", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key" }],
    });
    const prompts = fakePrompts(true);

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action");

    expect(prompts.confirm).toHaveBeenCalledWith(
      'Secret "api-key" in "actions/My Action" has no value yet - create a keyword placeholder for it?'
    );
    expect(prompts.text).toHaveBeenCalledWith(
      "Env var name for this secret (default: API_KEY)"
    );
    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.secrets).toEqual([{ name: "api-key", value: "##API_KEY##" }]);
  });

  it("uses a typed env var name over the derived default", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key" }],
    });
    const prompts = fakePrompts(true, "CUSTOM_NAME");

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action");

    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.secrets).toEqual([{ name: "api-key", value: "##CUSTOM_NAME##" }]);
  });

  it("leaves the secret alone, and doesn't write anything, when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key" }],
    });
    const prompts = fakePrompts(false);

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action");

    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.secrets).toEqual([{ name: "api-key" }]);
  });

  it("handles a blank string value the same as a missing one", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key", value: "" }],
    });
    const prompts = fakePrompts(true);

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action");

    expect(prompts.confirm).toHaveBeenCalled();
  });

  it("never prompts, and leaves every blank secret alone, when autoDecline is true (--yes/--import)", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key" }],
    });
    const prompts = fakePrompts(true);

    await offerToScaffoldBlankSecrets(prompts, dir, actionsEntity, "My Action", true);

    expect(prompts.confirm).not.toHaveBeenCalled();
    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.secrets).toEqual([{ name: "api-key" }]);
  });
});

describe("checkPlaceholderEnvValues", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("passes with nothing to stub/warn about when the record has no placeholders", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", { name: "My Action" });

    await expect(
      checkPlaceholderEnvValues(dir, "my-tenant", actionsEntity, "My Action")
    ).resolves.toBe(true);
  });

  it("passes when every referenced placeholder already has a real env value", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key", value: "##API_KEY##" }],
    });
    await writeFile(join(dir, ".env"), "API_KEY=real-value\n");

    await expect(
      checkPlaceholderEnvValues(dir, "my-tenant", actionsEntity, "My Action")
    ).resolves.toBe(true);
  });

  it("fails, and stubs a blank entry, when a referenced placeholder has no env value yet", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key", value: "##API_KEY##" }],
    });

    await expect(
      checkPlaceholderEnvValues(dir, "my-tenant", actionsEntity, "My Action")
    ).resolves.toBe(false);
    expect(await readAllTenantEnvValues(dir)).toEqual({ API_KEY: "" });
  });

  it("fails when the env var is present but blank", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key", value: "##API_KEY##" }],
    });
    await writeFile(join(dir, ".env"), "API_KEY=\n");

    await expect(
      checkPlaceholderEnvValues(dir, "my-tenant", actionsEntity, "My Action")
    ).resolves.toBe(false);
  });

  it("never stubs or reports a placeholder that already has a value", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [
        { name: "one", value: "##ONE##" },
        { name: "two", value: "##TWO##" },
      ],
    });
    await writeFile(join(dir, ".env"), "ONE=real-value\n");

    await expect(
      checkPlaceholderEnvValues(dir, "my-tenant", actionsEntity, "My Action")
    ).resolves.toBe(false);
    expect(await readAllTenantEnvValues(dir)).toEqual({ ONE: "real-value", TWO: "" });
  });
});

describe("runImportPreflightChecks", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("with autoDecline, never scaffolds a blank secret but still checks/stubs any existing placeholder", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [
        { name: "api-key" },
        { name: "already-templated", value: "##ALREADY_TEMPLATED##" },
      ],
    });
    const prompts = fakePrompts(true);

    const ready = await runImportPreflightChecks(
      prompts,
      dir,
      "my-tenant",
      actionsEntity,
      "My Action",
      true
    );

    expect(ready).toBe(false);
    expect(prompts.confirm).not.toHaveBeenCalled();
    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.secrets).toEqual([
      { name: "api-key" },
      { name: "already-templated", value: "##ALREADY_TEMPLATED##" },
    ]);
    expect(await readAllTenantEnvValues(dir)).toEqual({ ALREADY_TEMPLATED: "" });
  });

  it("picks up a freshly-scaffolded placeholder in the same pass and still reports it missing", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", {
      name: "My Action",
      secrets: [{ name: "api-key" }],
    });
    const prompts = fakePrompts(true);

    const ready = await runImportPreflightChecks(
      prompts,
      dir,
      "my-tenant",
      actionsEntity,
      "My Action"
    );

    expect(ready).toBe(false);
    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.secrets).toEqual([{ name: "api-key", value: "##API_KEY##" }]);
    expect(await readAllTenantEnvValues(dir)).toEqual({ API_KEY: "" });
  });

  it("passes straight through when there's nothing to scaffold or check", async () => {
    dir = await mkdtemp(join(tmpdir(), "import-preflight-test-"));
    await writeActionMetadata(dir, "My Action", { name: "My Action" });

    const ready = await runImportPreflightChecks(
      fakePrompts(true),
      dir,
      "my-tenant",
      actionsEntity,
      "My Action"
    );

    expect(ready).toBe(true);
  });
});
