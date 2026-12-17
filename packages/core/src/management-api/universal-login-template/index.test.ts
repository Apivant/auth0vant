import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createUniversalLoginTemplateNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createUniversalLoginTemplateNamespace", () => {
  it("returns the raw get() response", async () => {
    const template = createUniversalLoginTemplateNamespace(
      createFakeClient({ body: "<!DOCTYPE html>..." })
    );

    await expect(template.get()).resolves.toEqual({ body: "<!DOCTYPE html>..." });
  });

  it("echoes the pushed body back from update(), since PUT itself returns no body", async () => {
    const template = createUniversalLoginTemplateNamespace(createFakeClient(undefined));

    await expect(template.update({ body: "<!DOCTYPE html>..." })).resolves.toEqual({
      body: "<!DOCTYPE html>...",
    });
  });

  it("calls delete() with no body", async () => {
    const template = createUniversalLoginTemplateNamespace(createFakeClient(undefined));

    await expect(template.delete()).resolves.toBeUndefined();
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const template = createUniversalLoginTemplateNamespace(
        createFakeClient({ body: "<!DOCTYPE html>..." })
      );

      await expect(template.get()).resolves.toBeDefined();
      await expect(
        template.update({ body: "<!DOCTYPE html>..." })
      ).resolves.toBeDefined();
      await template.delete();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const template = createUniversalLoginTemplateNamespace({ request: vi.fn() });

      await expect(template.get([])).rejects.toThrow(
        "Missing required scope: read:branding"
      );
      await expect(template.update({ body: "..." }, [])).rejects.toThrow(
        "Missing required scope: update:branding"
      );
      await expect(template.delete([])).rejects.toThrow(
        "Missing required scope: delete:branding"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const template = createUniversalLoginTemplateNamespace(
        createFakeClient({ body: "<!DOCTYPE html>..." })
      );

      await expect(template.get(["read:branding"])).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const template = createUniversalLoginTemplateNamespace({ request: vi.fn() }, []);

      await expect(template.update({ body: "..." })).rejects.toThrow(
        "Missing required scope: update:branding"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const template = createUniversalLoginTemplateNamespace(
        createFakeClient(undefined),
        []
      );

      await expect(
        template.update({ body: "..." }, ["update:branding"])
      ).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const template = createUniversalLoginTemplateNamespace(
        createFakeClient(undefined),
        ["update:branding"]
      );

      await expect(template.update({ body: "..." })).resolves.toBeDefined();
    });
  });
});
