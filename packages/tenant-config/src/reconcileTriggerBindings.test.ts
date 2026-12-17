import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { findEntityDefinition } from "./entityRegistry.js";
import { writeEntityRecord } from "./localEntityFiles.js";
import {
  reconcileActionTriggerBindings,
  unbindActionFromTriggers,
} from "./reconcileTriggerBindings.js";

const actionsEntity = findEntityDefinition("actions")!;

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

function fakePrompts(): { prompts: PromptSession; print: ReturnType<typeof vi.fn> } {
  const print = vi.fn();
  return { prompts: { print } as unknown as PromptSession, print };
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

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action");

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

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action");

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

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action");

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

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action");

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

    await reconcileActionTriggerBindings(api, dir, prompts, "My Action");

    expect(listBindings).toHaveBeenCalledWith("post-login");
    expect(listBindings).toHaveBeenCalledWith("pre-user-registration");
    expect(updateBindings).toHaveBeenCalledTimes(2);
  });
});

describe("unbindActionFromTriggers", () => {
  it("removes the action from every trigger it's bound to, echoing back every other binding", async () => {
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

    const unboundFrom = await unbindActionFromTriggers(api, "act1");

    expect(updateBindings).toHaveBeenCalledWith("post-login", [
      { ref: { type: "binding_id", value: "binding2" }, display_name: "Other Action" },
    ]);
    expect(updateBindings).toHaveBeenCalledWith("pre-user-registration", []);
    expect(unboundFrom).toEqual(["post-login", "pre-user-registration"]);
  });

  it("leaves a trigger's bindings untouched when the action isn't bound to it", async () => {
    const { api, updateBindings } = fakeTriggersApi(["post-login"], {
      "post-login": [
        { id: "binding1", display_name: "Other Action", action: { id: "other-act" } },
      ],
    });

    const unboundFrom = await unbindActionFromTriggers(api, "act1");

    expect(updateBindings).not.toHaveBeenCalled();
    expect(unboundFrom).toEqual([]);
  });

  it("skips excluded trigger types (custom-token-exchange, event-stream)", async () => {
    const { api, listBindings } = fakeTriggersApi([
      "custom-token-exchange",
      "event-stream",
    ]);

    const unboundFrom = await unbindActionFromTriggers(api, "act1");

    expect(listBindings).not.toHaveBeenCalled();
    expect(unboundFrom).toEqual([]);
  });
});
