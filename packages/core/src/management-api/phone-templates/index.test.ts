import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createPhoneTemplatesNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createPhoneTemplatesNamespace", () => {
  it("returns the raw get() response", async () => {
    const templates = createPhoneTemplatesNamespace(
      createFakeClient({ id: "pt_123", type: "otp_verify" })
    );

    await expect(templates.get("pt_123")).resolves.toEqual({
      id: "pt_123",
      type: "otp_verify",
    });
  });

  it("flattens list()'s templates envelope", async () => {
    const templates = createPhoneTemplatesNamespace(
      createFakeClient({ templates: [{ id: "pt_123", type: "otp_verify" }] })
    );

    await expect(templates.list()).resolves.toEqual([
      { id: "pt_123", type: "otp_verify" },
    ]);
  });

  it("returns [] when list() answers with no templates key at all", async () => {
    const templates = createPhoneTemplatesNamespace(createFakeClient({}));

    await expect(templates.list()).resolves.toEqual([]);
  });

  it("returns the raw create() response", async () => {
    const templates = createPhoneTemplatesNamespace(
      createFakeClient({ id: "pt_123", type: "otp_verify" })
    );

    await expect(templates.create({ type: "otp_verify" })).resolves.toEqual({
      id: "pt_123",
      type: "otp_verify",
    });
  });

  it("returns the raw update() response", async () => {
    const templates = createPhoneTemplatesNamespace(
      createFakeClient({ id: "pt_123", disabled: true })
    );

    await expect(templates.update("pt_123", { disabled: true })).resolves.toEqual({
      id: "pt_123",
      disabled: true,
    });
  });

  it("calls delete() with no body", async () => {
    const templates = createPhoneTemplatesNamespace(createFakeClient(undefined));

    await expect(templates.delete("pt_123")).resolves.toBeUndefined();
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const templates = createPhoneTemplatesNamespace(
        createFakeClient({ id: "pt_123", type: "otp_verify" })
      );

      await expect(templates.get("pt_123")).resolves.toBeDefined();
      await expect(templates.list()).resolves.toBeDefined();
      await expect(templates.create({ type: "otp_verify" })).resolves.toBeDefined();
      await expect(templates.update("pt_123", {})).resolves.toBeDefined();
      await templates.delete("pt_123");
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const templates = createPhoneTemplatesNamespace({ request: vi.fn() });

      await expect(templates.get("pt_123", [])).rejects.toThrow(
        "Missing required scope: read:phone_templates"
      );
      await expect(templates.list({}, [])).rejects.toThrow(
        "Missing required scope: read:phone_templates"
      );
      await expect(templates.create({ type: "otp_verify" }, [])).rejects.toThrow(
        "Missing required scope: create:phone_templates"
      );
      await expect(templates.update("pt_123", {}, [])).rejects.toThrow(
        "Missing required scope: update:phone_templates"
      );
      await expect(templates.delete("pt_123", [])).rejects.toThrow(
        "Missing required scope: delete:phone_templates"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const templates = createPhoneTemplatesNamespace(
        createFakeClient({ id: "pt_123", type: "otp_verify" })
      );

      await expect(
        templates.get("pt_123", ["read:phone_templates"])
      ).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const templates = createPhoneTemplatesNamespace({ request: vi.fn() }, []);

      await expect(templates.update("pt_123", {})).rejects.toThrow(
        "Missing required scope: update:phone_templates"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const templates = createPhoneTemplatesNamespace(
        createFakeClient({ id: "pt_123" }),
        []
      );

      await expect(
        templates.update("pt_123", {}, ["update:phone_templates"])
      ).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const templates = createPhoneTemplatesNamespace(
        createFakeClient({ id: "pt_123" }),
        ["update:phone_templates"]
      );

      await expect(templates.update("pt_123", {})).resolves.toBeDefined();
    });
  });
});
