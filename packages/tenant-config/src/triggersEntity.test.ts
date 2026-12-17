import { describe, expect, it, vi } from "vitest";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getTriggerRecord,
  listTriggerRecords,
  updateTriggerRecord,
} from "./triggersEntity.js";

const binding = {
  id: "binding-abc123",
  trigger_id: "post-login",
  display_name: "My Action",
  action: { id: "action-abc123", name: "My Action" },
};

function fakeApi(overrides: {
  listTriggers?: (...args: unknown[]) => Promise<unknown>;
  listBindings?: (...args: unknown[]) => Promise<unknown>;
  updateBindings?: (...args: unknown[]) => Promise<unknown>;
}): Auth0ManagementApiClient {
  return { triggers: overrides } as unknown as Auth0ManagementApiClient;
}

describe("listTriggerRecords", () => {
  it("writes one record per trigger id, each wrapping its live bindings", async () => {
    const listTriggers = vi
      .fn()
      .mockResolvedValue([{ id: "post-login" }, { id: "pre-user-registration" }]);
    const listBindings = vi
      .fn()
      .mockImplementation(async (triggerId: string) =>
        triggerId === "post-login" ? [binding] : []
      );
    const api = fakeApi({ listTriggers, listBindings });

    await expect(listTriggerRecords(api)).resolves.toEqual([
      { trigger_id: "post-login", bindings: [binding] },
      { trigger_id: "pre-user-registration", bindings: [] },
    ]);
  });

  it("still writes a record (with empty bindings) for a trigger nothing is bound to", async () => {
    const listTriggers = vi.fn().mockResolvedValue([{ id: "post-change-password" }]);
    const listBindings = vi.fn().mockResolvedValue([]);
    const api = fakeApi({ listTriggers, listBindings });

    await expect(listTriggerRecords(api)).resolves.toEqual([
      { trigger_id: "post-change-password", bindings: [] },
    ]);
  });

  it("excludes event-stream and custom-token-exchange - bound through other entities entirely", async () => {
    const listTriggers = vi
      .fn()
      .mockResolvedValue([
        { id: "post-login" },
        { id: "event-stream" },
        { id: "custom-token-exchange" },
      ]);
    const listBindings = vi.fn().mockResolvedValue([]);
    const api = fakeApi({ listTriggers, listBindings });

    const records = await listTriggerRecords(api);

    expect(records.map((record) => record.trigger_id)).toEqual(["post-login"]);
    expect(listBindings).toHaveBeenCalledTimes(1);
    expect(listBindings).toHaveBeenCalledWith("post-login");
  });
});

describe("getTriggerRecord", () => {
  it("re-fetches just the one trigger's bindings", async () => {
    const listBindings = vi.fn().mockResolvedValue([binding]);
    const api = fakeApi({ listBindings });

    await expect(getTriggerRecord(api, "post-login")).resolves.toEqual({
      trigger_id: "post-login",
      bindings: [binding],
    });
    expect(listBindings).toHaveBeenCalledWith("post-login");
  });

  it("rejects an excluded trigger id", async () => {
    const api = fakeApi({ listBindings: vi.fn() });

    await expect(getTriggerRecord(api, "event-stream")).rejects.toThrow(
      '"event-stream" is not a "triggers" entity id.'
    );
  });
});

describe("updateTriggerRecord", () => {
  it("re-specifies an existing binding unchanged by its own binding_id", async () => {
    const updateBindings = vi.fn().mockResolvedValue([binding]);
    const api = fakeApi({ updateBindings });

    await updateTriggerRecord(api, "post-login", { bindings: [binding] });

    expect(updateBindings).toHaveBeenCalledWith("post-login", [
      { ref: { type: "binding_id", value: "binding-abc123" }, display_name: "My Action" },
    ]);
  });

  it("reorders bindings by re-sending them in the new order", async () => {
    const otherBinding = {
      ...binding,
      id: "binding-def456",
      display_name: "Other Action",
    };
    const updateBindings = vi.fn().mockResolvedValue([otherBinding, binding]);
    const api = fakeApi({ updateBindings });

    await updateTriggerRecord(api, "post-login", {
      bindings: [otherBinding, binding],
    });

    expect(updateBindings).toHaveBeenCalledWith("post-login", [
      {
        ref: { type: "binding_id", value: "binding-def456" },
        display_name: "Other Action",
      },
      { ref: { type: "binding_id", value: "binding-abc123" }, display_name: "My Action" },
    ]);
  });

  it("binds a hand-added entry by action.id when it has no binding id of its own", async () => {
    const updateBindings = vi.fn().mockResolvedValue([binding]);
    const api = fakeApi({ updateBindings });

    await updateTriggerRecord(api, "post-login", {
      bindings: [{ action: { id: "action-new123" }, display_name: "New Action" }],
    });

    expect(updateBindings).toHaveBeenCalledWith("post-login", [
      { ref: { type: "action_id", value: "action-new123" }, display_name: "New Action" },
    ]);
  });

  it("drops a binding by simply leaving it out of the array", async () => {
    const updateBindings = vi.fn().mockResolvedValue([]);
    const api = fakeApi({ updateBindings });

    await updateTriggerRecord(api, "post-login", { bindings: [] });

    expect(updateBindings).toHaveBeenCalledWith("post-login", []);
  });

  it("returns the live response re-wrapped as a trigger record", async () => {
    const updateBindings = vi.fn().mockResolvedValue([binding]);
    const api = fakeApi({ updateBindings });

    await expect(
      updateTriggerRecord(api, "post-login", { bindings: [binding] })
    ).resolves.toEqual({ trigger_id: "post-login", bindings: [binding] });
  });

  it("throws for an entry with neither an id nor an action.id", async () => {
    const api = fakeApi({ updateBindings: vi.fn() });

    await expect(
      updateTriggerRecord(api, "post-login", { bindings: [{ display_name: "Orphan" }] })
    ).rejects.toThrow(
      'A "triggers" binding needs either its own "id" or an "action.id".'
    );
  });

  it("rejects an excluded trigger id", async () => {
    const api = fakeApi({ updateBindings: vi.fn() });

    await expect(
      updateTriggerRecord(api, "custom-token-exchange", { bindings: [] })
    ).rejects.toThrow('"custom-token-exchange" is not a "triggers" entity id.');
  });
});
