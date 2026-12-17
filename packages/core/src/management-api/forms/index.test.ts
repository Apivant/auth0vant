import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createFormsNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createFormsNamespace", () => {
  it("returns the raw get() response", async () => {
    const forms = createFormsNamespace(
      createFakeClient({ id: "fm_123", name: "My Form" })
    );

    await expect(forms.get("fm_123")).resolves.toEqual({
      id: "fm_123",
      name: "My Form",
    });
  });

  it("expands every listed summary to its full record via get() - GET /forms alone is missing messages/languages/translations/nodes/start/ending/style entirely", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce([{ id: "fm_1" }, { id: "fm_2" }])
      .mockResolvedValueOnce({ id: "fm_1", name: "Form One", nodes: [{ id: "n1" }] })
      .mockResolvedValueOnce({ id: "fm_2", name: "Form Two", nodes: [{ id: "n2" }] });
    const forms = createFormsNamespace({ request });

    await expect(forms.list()).resolves.toEqual([
      { id: "fm_1", name: "Form One", nodes: [{ id: "n1" }] },
      { id: "fm_2", name: "Form Two", nodes: [{ id: "n2" }] },
    ]);
  });

  it("returns the raw create() response", async () => {
    const forms = createFormsNamespace(
      createFakeClient({ id: "fm_123", name: "My Form" })
    );

    await expect(forms.create({ name: "My Form" })).resolves.toEqual({
      id: "fm_123",
      name: "My Form",
    });
  });

  it("returns the raw update() response", async () => {
    const forms = createFormsNamespace(
      createFakeClient({ id: "fm_123", name: "Renamed" })
    );

    await expect(forms.update("fm_123", { name: "Renamed" })).resolves.toEqual({
      id: "fm_123",
      name: "Renamed",
    });
  });

  it("calls delete() with no body", async () => {
    const forms = createFormsNamespace(createFakeClient(undefined));

    await expect(forms.delete("fm_123")).resolves.toBeUndefined();
  });

  describe("scopes", () => {
    it("rejects each method when the given scopes are missing what it needs", async () => {
      const forms = createFormsNamespace({ request: vi.fn() });

      await expect(forms.get("fm_123", undefined, [])).rejects.toThrow(
        "Missing required scope: read:forms"
      );
      await expect(forms.list({}, [])).rejects.toThrow(
        "Missing required scope: read:forms"
      );
      await expect(forms.create({ name: "x" }, [])).rejects.toThrow(
        "Missing required scope: create:forms"
      );
      await expect(forms.update("fm_123", {}, [])).rejects.toThrow(
        "Missing required scope: update:forms"
      );
      await expect(forms.delete("fm_123", [])).rejects.toThrow(
        "Missing required scope: delete:forms"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const forms = createFormsNamespace(createFakeClient({ id: "fm_123" }));

      await expect(forms.get("fm_123", undefined, ["read:forms"])).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const forms = createFormsNamespace({ request: vi.fn() }, []);

      await expect(forms.update("fm_123", {})).rejects.toThrow(
        "Missing required scope: update:forms"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const forms = createFormsNamespace(createFakeClient({ id: "fm_123" }), []);

      await expect(forms.update("fm_123", {}, ["update:forms"])).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const forms = createFormsNamespace(createFakeClient({ id: "fm_123" }), [
        "update:forms",
      ]);

      await expect(forms.update("fm_123", {})).resolves.toBeDefined();
    });
  });
});
