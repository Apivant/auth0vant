import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { findEntityDefinition } from "./entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "./localEntityFiles.js";
import {
  confirmActionDeployment,
  reconcileActionTriggerBindings,
  unbindActionFromTriggers,
} from "./reconcileTriggerBindings.js";

const actionsEntity = findEntityDefinition("actions")!;
const triggersEntity = findEntityDefinition("triggers")!;

function fakeApi(bindings: Record<string, unknown>[] = []): {
  api: Auth0ManagementApiClient;
  listBindings: ReturnType<typeof vi.fn>;
  updateBindings: ReturnType<typeof vi.fn>;
} {
  const listBindings = vi.fn().mockResolvedValue(bindings);
  const updateBindings = vi.fn().mockResolvedValue([]);
  return {
    api: {
      triggers: { listBindings, updateBindings },
    } as unknown as Auth0ManagementApiClient,
    listBindings,
    updateBindings,
  };
}

// `confirm` defaults to true ("bind it") - every test that cares about declining passes its own
// prompts object instead, same convention as actions.ts's own test helpers.
function fakePrompts(confirmed = true): {
  prompts: PromptSession;
  print: ReturnType<typeof vi.fn>;
  confirm: ReturnType<typeof vi.fn>;
} {
  const print = vi.fn();
  const confirm = vi.fn().mockResolvedValue(confirmed);
  return { prompts: { print, confirm } as unknown as PromptSession, print, confirm };
}

function fakeTriggersApi(
  triggerIds: string[],
  bindingsByTrigger: Record<string, Record<string, unknown>[]> = {}
): {
  api: Auth0ManagementApiClient;
  listBindings: ReturnType<typeof vi.fn>;
  updateBindings: ReturnType<typeof vi.fn>;
} {
  const listBindings = vi.fn(
    async (triggerId: string) => bindingsByTrigger[triggerId] ?? []
  );
  const updateBindings = vi.fn().mockResolvedValue([]);
  return {
    api: {
      triggers: {
        listTriggers: async () => triggerIds.map((id) => ({ id })),
        listBindings,
        updateBindings,
      },
    } as unknown as Auth0ManagementApiClient,
    listBindings,
    updateBindings,
  };
}

async function writeAction(
  dir: string,
  name: string,
  record: Record<string, unknown>
): Promise<void> {
  await writeEntityRecord(dir, actionsEntity, { code: "// noop", ...record }, name);
}

describe("confirmActionDeployment", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("does nothing, and asks nothing, when skipConfirm is true", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
    });

    const { prompts, confirm } = fakePrompts(true);

    await confirmActionDeployment(dir, prompts, "My Action", true);

    expect(confirm).not.toHaveBeenCalled();
    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.all_changes_deployed).toBeUndefined();
  });

  it("asks by the action's display name, and writes all_changes_deployed: true when confirmed", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
    });

    const { prompts, confirm } = fakePrompts(true);

    await confirmActionDeployment(dir, prompts, "My Action", false);

    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining('Deploy "My Action" and bind it to its trigger(s) now?')
    );
    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.all_changes_deployed).toBe(true);
  });

  it("writes all_changes_deployed: false when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: true, // e.g. carried over from wherever this was migrated from
    });

    const { prompts } = fakePrompts(false);

    await confirmActionDeployment(dir, prompts, "My Action", false);

    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.all_changes_deployed).toBe(false);
  });

  it("falls back to the base file name in the prompt when the record has no name", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      supported_triggers: [{ id: "post-login" }],
    });

    const { prompts, confirm } = fakePrompts(true);

    await confirmActionDeployment(dir, prompts, "My Action", false);

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Deploy "My Action"'));
  });

  it("leaves every other field untouched", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      name: "My Action",
      runtime: "node22",
      dependencies: [{ name: "axios", version: "1.6.8" }],
      supported_triggers: [{ id: "post-login", version: "v3" }],
    });

    const { prompts } = fakePrompts(true);

    await confirmActionDeployment(dir, prompts, "My Action", false);

    const record = await readEntityRecord(dir, actionsEntity, "My Action");
    expect(record.runtime).toBe("node22");
    expect(record.dependencies).toEqual([{ name: "axios", version: "1.6.8" }]);
    expect(record.supported_triggers).toEqual([{ id: "post-login", version: "v3" }]);
    expect(record.code).toBe("// noop");
  });
});

describe("reconcileActionTriggerBindings", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("does nothing and makes no API calls when all_changes_deployed isn't true", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: false,
    });

    const { api, listBindings } = fakeApi();
    const { prompts } = fakePrompts();

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: true,
    });

    expect(listBindings).not.toHaveBeenCalled();
  });

  it("adds the action to its trigger's bindings when deployed and not yet bound", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: true,
    });

    const { api, updateBindings } = fakeApi([
      {
        id: "binding1",
        display_name: "Dashboard-Only Action",
        action: { id: "other-act", name: "Dashboard-Only Action" },
      },
    ]);
    const { prompts, print } = fakePrompts();

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: true,
    });

    expect(updateBindings).toHaveBeenCalledWith("post-login", [
      {
        ref: { type: "binding_id", value: "binding1" },
        display_name: "Dashboard-Only Action",
      },
      { ref: { type: "action_id", value: "act1" }, display_name: "My Action" },
    ]);
    expect(print).toHaveBeenCalledWith(
      expect.stringContaining('Bound "My Action" to trigger "post-login"')
    );
  });

  it("does nothing when the action is already bound to its trigger", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: true,
    });

    const { api, updateBindings } = fakeApi([
      {
        id: "binding1",
        display_name: "My Action",
        action: { id: "act1", name: "My Action" },
      },
    ]);
    const { prompts, print } = fakePrompts();

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: true,
    });

    expect(updateBindings).not.toHaveBeenCalled();
    expect(print).not.toHaveBeenCalled();
  });

  it("skips excluded trigger types (custom-token-exchange, event-stream)", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "custom-token-exchange" }, { id: "event-stream" }],
      all_changes_deployed: true,
    });

    const { api, listBindings } = fakeApi();
    const { prompts } = fakePrompts();

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: true,
    });

    expect(listBindings).not.toHaveBeenCalled();
  });

  it("reconciles every supported trigger independently", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }, { id: "pre-user-registration" }],
      all_changes_deployed: true,
    });

    const { api, listBindings, updateBindings } = fakeApi([]);
    const { prompts } = fakePrompts();

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: true,
    });

    expect(listBindings).toHaveBeenCalledWith("post-login");
    expect(listBindings).toHaveBeenCalledWith("pre-user-registration");
    expect(updateBindings).toHaveBeenCalledTimes(2);
  });

  it("asks before binding, and does nothing when declined", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: true,
    });

    const { api, updateBindings } = fakeApi([]);
    const { prompts, confirm } = fakePrompts(false);

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: false,
    });

    expect(confirm).toHaveBeenCalledWith(
      'Bind "My Action" to trigger "post-login" now that it\'s deployed?'
    );
    expect(updateBindings).not.toHaveBeenCalled();
  });

  it("binds without asking when skipConfirm is true, even though options.skipConfirm bypasses the prompt", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: true,
    });

    const { api, updateBindings } = fakeApi([]);
    const { prompts, confirm } = fakePrompts(false);

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: true,
    });

    expect(confirm).not.toHaveBeenCalled();
    expect(updateBindings).toHaveBeenCalledWith("post-login", [
      { ref: { type: "action_id", value: "act1" }, display_name: "My Action" },
    ]);
  });

  it("writes the refreshed, trimmed bindings back to the local triggers/<id>.json file", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    await writeAction(dir, "My Action", {
      id: "act1",
      name: "My Action",
      supported_triggers: [{ id: "post-login" }],
      all_changes_deployed: true,
    });

    const updateBindings = vi.fn().mockResolvedValue([
      {
        id: "binding1",
        trigger_id: "post-login",
        display_name: "My Action",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        action: {
          id: "act1",
          name: "My Action",
          code: "exports.onExecutePostLogin = () => {};",
          current_version: { number: 1 },
          deployed_version: { number: 1 },
        },
      },
    ]);
    const api = {
      triggers: { listBindings: vi.fn().mockResolvedValue([]), updateBindings },
    } as unknown as Auth0ManagementApiClient;
    const { prompts } = fakePrompts(true);

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action", {
      skipConfirm: true,
    });

    const written = await readEntityRecord(dir, triggersEntity, "post-login");
    expect(written).toEqual({
      trigger_id: "post-login",
      bindings: [
        {
          id: "binding1",
          display_name: "My Action",
          action: { id: "act1", name: "My Action" },
        },
      ],
    });
  });
});

describe("unbindActionFromTriggers", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("removes the action from every trigger it's bound to, echoing back every other binding", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    const { api, updateBindings } = fakeTriggersApi(
      ["post-login", "pre-user-registration"],
      {
        "post-login": [
          { id: "binding1", display_name: "My Action", action: { id: "act1" } },
          { id: "binding2", display_name: "Other Action", action: { id: "other-act" } },
        ],
        "pre-user-registration": [
          { id: "binding3", display_name: "My Action", action: { id: "act1" } },
        ],
      }
    );

    const unboundFrom = await unbindActionFromTriggers(api, dir, "act1");

    expect(updateBindings).toHaveBeenCalledWith("post-login", [
      { ref: { type: "binding_id", value: "binding2" }, display_name: "Other Action" },
    ]);
    expect(updateBindings).toHaveBeenCalledWith("pre-user-registration", []);
    expect(unboundFrom).toEqual(["post-login", "pre-user-registration"]);
  });

  it("leaves a trigger's bindings untouched when the action isn't bound to it", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    const { api, updateBindings } = fakeTriggersApi(["post-login"], {
      "post-login": [
        { id: "binding1", display_name: "Other Action", action: { id: "other-act" } },
      ],
    });

    const unboundFrom = await unbindActionFromTriggers(api, dir, "act1");

    expect(updateBindings).not.toHaveBeenCalled();
    expect(unboundFrom).toEqual([]);
  });

  it("skips excluded trigger types (custom-token-exchange, event-stream)", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    const { api, listBindings } = fakeTriggersApi([
      "custom-token-exchange",
      "event-stream",
    ]);

    const unboundFrom = await unbindActionFromTriggers(api, dir, "act1");

    expect(listBindings).not.toHaveBeenCalled();
    expect(unboundFrom).toEqual([]);
  });

  it("writes the refreshed, trimmed bindings back to the local triggers/<id>.json file", async () => {
    dir = await mkdtemp(join(tmpdir(), "reconcile-trigger-test-"));
    // fakeTriggersApi's updateBindings resolves [] by default - exactly what the live API would
    // echo back here, since this action was the only one bound to "post-login".
    const { api } = fakeTriggersApi(["post-login"], {
      "post-login": [
        {
          id: "binding1",
          trigger_id: "post-login",
          display_name: "My Action",
          created_at: "2026-01-01T00:00:00.000Z",
          action: { id: "act1", name: "My Action", code: "// noop" },
        },
      ],
    });

    await unbindActionFromTriggers(api, dir, "act1");

    const written = await readEntityRecord(dir, triggersEntity, "post-login");
    expect(written).toEqual({ trigger_id: "post-login", bindings: [] });
  });
});
