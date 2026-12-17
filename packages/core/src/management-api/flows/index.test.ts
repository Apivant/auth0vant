import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createFlowsNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createFlowsNamespace", () => {
  it("returns the raw get() response", async () => {
    const flows = createFlowsNamespace(
      createFakeClient({ id: "fl_123", name: "My Flow" })
    );

    await expect(flows.get("fl_123")).resolves.toEqual({
      id: "fl_123",
      name: "My Flow",
    });
  });

  it("expands every listed summary to its full record via get() - GET /flows alone is missing `actions` entirely", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce([{ id: "fl_1" }, { id: "fl_2" }])
      .mockResolvedValueOnce({ id: "fl_1", name: "Flow One", actions: [{ id: "a1" }] })
      .mockResolvedValueOnce({ id: "fl_2", name: "Flow Two", actions: [{ id: "a2" }] });
    const flows = createFlowsNamespace({ request });

    await expect(flows.list()).resolves.toEqual([
      { id: "fl_1", name: "Flow One", actions: [{ id: "a1" }] },
      { id: "fl_2", name: "Flow Two", actions: [{ id: "a2" }] },
    ]);
  });

  it("returns the raw create() response", async () => {
    const flows = createFlowsNamespace(
      createFakeClient({ id: "fl_123", name: "My Flow" })
    );

    await expect(flows.create({ name: "My Flow" })).resolves.toEqual({
      id: "fl_123",
      name: "My Flow",
    });
  });

  it("returns the raw update() response", async () => {
    const flows = createFlowsNamespace(
      createFakeClient({ id: "fl_123", name: "Renamed" })
    );

    await expect(flows.update("fl_123", { name: "Renamed" })).resolves.toEqual({
      id: "fl_123",
      name: "Renamed",
    });
  });

  it("calls delete() with no body", async () => {
    const flows = createFlowsNamespace(createFakeClient(undefined));

    await expect(flows.delete("fl_123")).resolves.toBeUndefined();
  });

  describe("scopes", () => {
    it("rejects each method when the given scopes are missing what it needs", async () => {
      const flows = createFlowsNamespace({ request: vi.fn() });

      await expect(flows.get("fl_123", undefined, [])).rejects.toThrow(
        "Missing required scope: read:flows"
      );
      await expect(flows.list({}, [])).rejects.toThrow(
        "Missing required scope: read:flows"
      );
      await expect(flows.create({ name: "x" }, [])).rejects.toThrow(
        "Missing required scope: create:flows"
      );
      await expect(flows.update("fl_123", {}, [])).rejects.toThrow(
        "Missing required scope: update:flows"
      );
      await expect(flows.delete("fl_123", [])).rejects.toThrow(
        "Missing required scope: delete:flows"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const flows = createFlowsNamespace(createFakeClient({ id: "fl_123" }));

      await expect(flows.get("fl_123", undefined, ["read:flows"])).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const flows = createFlowsNamespace({ request: vi.fn() }, []);

      await expect(flows.update("fl_123", {})).rejects.toThrow(
        "Missing required scope: update:flows"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const flows = createFlowsNamespace(createFakeClient({ id: "fl_123" }), []);

      await expect(flows.update("fl_123", {}, ["update:flows"])).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const flows = createFlowsNamespace(createFakeClient({ id: "fl_123" }), [
        "update:flows",
      ]);

      await expect(flows.update("fl_123", {})).resolves.toBeDefined();
    });
  });
});
