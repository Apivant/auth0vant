import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createEmailTemplatesNamespace } from "./index.js";

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createEmailTemplatesNamespace", () => {
  it("returns the raw get() response", async () => {
    const emailTemplates = createEmailTemplatesNamespace(
      createFakeClient({ template: "welcome_email", subject: "Welcome!" })
    );

    await expect(emailTemplates.get("welcome_email")).resolves.toEqual({
      template: "welcome_email",
      subject: "Welcome!",
    });
  });

  it("returns the raw create() response", async () => {
    const emailTemplates = createEmailTemplatesNamespace(
      createFakeClient({ template: "welcome_email", subject: "Welcome!" })
    );

    await expect(
      emailTemplates.create({ template: "welcome_email", subject: "Welcome!" })
    ).resolves.toEqual({ template: "welcome_email", subject: "Welcome!" });
  });

  it("returns the raw update() response", async () => {
    const emailTemplates = createEmailTemplatesNamespace(
      createFakeClient({ template: "welcome_email", subject: "Updated!" })
    );

    await expect(
      emailTemplates.update("welcome_email", { subject: "Updated!" })
    ).resolves.toEqual({ template: "welcome_email", subject: "Updated!" });
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const emailTemplates = createEmailTemplatesNamespace(
        createFakeClient({ template: "welcome_email" })
      );

      await expect(emailTemplates.get("welcome_email")).resolves.toBeDefined();
      await expect(
        emailTemplates.create({ template: "welcome_email" })
      ).resolves.toBeDefined();
      await expect(emailTemplates.update("welcome_email", {})).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const emailTemplates = createEmailTemplatesNamespace({ request: vi.fn() });

      await expect(emailTemplates.get("welcome_email", [])).rejects.toThrow(
        "Missing required scope: read:email_templates"
      );
      await expect(
        emailTemplates.create({ template: "welcome_email" }, [])
      ).rejects.toThrow("Missing required scope: create:email_templates");
      await expect(emailTemplates.update("welcome_email", {}, [])).rejects.toThrow(
        "Missing required scope: update:email_templates"
      );
    });

    it("succeeds when the given scopes include what's needed", async () => {
      const emailTemplates = createEmailTemplatesNamespace(
        createFakeClient({ template: "welcome_email" })
      );

      await expect(
        emailTemplates.get("welcome_email", ["read:email_templates"])
      ).resolves.toBeDefined();
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const emailTemplates = createEmailTemplatesNamespace({ request: vi.fn() }, []);

      await expect(emailTemplates.update("welcome_email", {})).rejects.toThrow(
        "Missing required scope: update:email_templates"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const emailTemplates = createEmailTemplatesNamespace(
        createFakeClient({ template: "welcome_email" }),
        []
      );

      await expect(
        emailTemplates.update("welcome_email", {}, ["update:email_templates"])
      ).resolves.toBeDefined();
    });

    it("succeeds when defaultScopes already covers what's needed", async () => {
      const emailTemplates = createEmailTemplatesNamespace(
        createFakeClient({ template: "welcome_email" }),
        ["update:email_templates"]
      );

      await expect(emailTemplates.update("welcome_email", {})).resolves.toBeDefined();
    });
  });
});
