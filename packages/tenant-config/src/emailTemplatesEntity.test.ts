import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  EMAIL_TEMPLATE_NAMES,
  getEmailTemplateRecord,
  listEmailTemplateRecords,
  updateEmailTemplateRecord,
} from "./emailTemplatesEntity.js";

const HERE = dirname(fileURLToPath(import.meta.url));

// The committed, regenerated-by-`npm run openapi:update` reference doc is the one place this
// project keeps a copy of the real EmailTemplateNameEnum (see update-schema.ts's "Enums" section) -
// reading it here means a `git diff tools/openapi/reference/emailTemplates.md` after that command
// isn't the only way to notice EMAIL_TEMPLATE_NAMES has drifted; this test fails too, in CI and
// locally, without anyone needing to remember to check by hand.
function readEmailTemplateNameEnumFromReference(): string[] {
  const text = readFileSync(
    join(HERE, "../../../tools/openapi/reference/emailTemplates.md"),
    "utf-8"
  );
  const line = text.split("\n").find((l) => l.includes("`EmailTemplateNameEnum`"));
  if (!line) {
    throw new Error(
      "No EmailTemplateNameEnum line found in tools/openapi/reference/emailTemplates.md"
    );
  }
  return [...line.matchAll(/`([^`]+)`/g)]
    .map((m) => m[1])
    .filter((value) => value !== "EmailTemplateNameEnum" && value !== "templateName");
}

type FakeNamespace = {
  get?: (...args: unknown[]) => Promise<unknown>;
  create?: (...args: unknown[]) => Promise<unknown>;
  update?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(emailTemplates: FakeNamespace): Auth0ManagementApiClient {
  return { emailTemplates } as unknown as Auth0ManagementApiClient;
}

describe("EMAIL_TEMPLATE_NAMES", () => {
  it("matches the OpenAPI schema's EmailTemplateNameEnum (run `npm run openapi:update` first if this fails)", () => {
    const fromReference = readEmailTemplateNameEnumFromReference();

    expect([...EMAIL_TEMPLATE_NAMES].sort()).toEqual([...fromReference].sort());
  });
});

describe("getEmailTemplateRecord", () => {
  it("returns the response tagged with its template name", async () => {
    const api = fakeApi({ get: async () => ({ subject: "Welcome!" }) });

    await expect(getEmailTemplateRecord(api, "welcome_email")).resolves.toEqual({
      template: "welcome_email",
      subject: "Welcome!",
    });
  });

  it("throws on an unknown template name", async () => {
    await expect(
      getEmailTemplateRecord(fakeApi({}), "not-a-real-template")
    ).rejects.toThrow(/Unknown email template/);
  });
});

describe("listEmailTemplateRecords", () => {
  it("returns a record for every template name that resolves", async () => {
    const api = fakeApi({ get: async () => ({ subject: "Hi" }) });

    const records = await listEmailTemplateRecords(api);

    expect(records).toHaveLength(EMAIL_TEMPLATE_NAMES.length);
    expect(records.map((r) => r.template).sort()).toEqual(
      [...EMAIL_TEMPLATE_NAMES].sort()
    );
  });

  it("skips a template that 404s (never configured) instead of failing", async () => {
    const api = fakeApi({
      get: async (id) => {
        if (id === "welcome_email") {
          throw new ManagementApiError(
            404,
            "/email-templates/welcome_email",
            "Not Found"
          );
        }
        return { subject: "Hi" };
      },
    });

    const records = await listEmailTemplateRecords(api);

    expect(records).toHaveLength(EMAIL_TEMPLATE_NAMES.length - 1);
    expect(records.some((r) => r.template === "welcome_email")).toBe(false);
  });

  it("skips async_approval when it 403s (feature not enabled)", async () => {
    const api = fakeApi({
      get: async (id) => {
        if (id === "async_approval") {
          throw new ManagementApiError(
            403,
            "/email-templates/async_approval",
            "Forbidden"
          );
        }
        return { subject: "Hi" };
      },
    });

    const records = await listEmailTemplateRecords(api);

    expect(records).toHaveLength(EMAIL_TEMPLATE_NAMES.length - 1);
    expect(records.some((r) => r.template === "async_approval")).toBe(false);
  });

  it("doesn't swallow a 403 for any template other than async_approval", async () => {
    const api = fakeApi({
      get: async (id) => {
        if (id === "welcome_email") {
          throw new ManagementApiError(
            403,
            "/email-templates/welcome_email",
            "Forbidden"
          );
        }
        return { subject: "Hi" };
      },
    });

    await expect(listEmailTemplateRecords(api)).rejects.toThrow(/403/);
  });

  it("doesn't swallow an error that isn't a 404 or async_approval's 403", async () => {
    const api = fakeApi({
      get: async (id) => {
        if (id === "welcome_email") {
          throw new ManagementApiError(
            500,
            "/email-templates/welcome_email",
            "Internal Server Error"
          );
        }
        return { subject: "Hi" };
      },
    });

    await expect(listEmailTemplateRecords(api)).rejects.toThrow(/500/);
  });
});

describe("updateEmailTemplateRecord", () => {
  it("strips the template field before calling update(), then returns the response", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      update: async (id, body) => {
        calls.push({ id, body });
        return { template: id, ...(body as Record<string, unknown>) };
      },
    });

    await expect(
      updateEmailTemplateRecord(api, "welcome_email", {
        template: "welcome_email",
        subject: "Welcome!",
      })
    ).resolves.toEqual({ template: "welcome_email", subject: "Welcome!" });

    expect(calls).toEqual([{ id: "welcome_email", body: { subject: "Welcome!" } }]);
  });

  it("falls back to create() when update() 404s (never configured on the tenant yet)", async () => {
    const createCalls: unknown[] = [];
    const api = fakeApi({
      update: async () => {
        throw new ManagementApiError(404, "/email-templates/welcome_email", "Not Found");
      },
      create: async (body) => {
        createCalls.push(body);
        return body as Record<string, unknown>;
      },
    });

    await expect(
      updateEmailTemplateRecord(api, "welcome_email", {
        template: "welcome_email",
        subject: "Welcome!",
      })
    ).resolves.toEqual({ template: "welcome_email", subject: "Welcome!" });

    expect(createCalls).toEqual([{ template: "welcome_email", subject: "Welcome!" }]);
  });

  it("doesn't swallow an update() error that isn't a 404", async () => {
    const api = fakeApi({
      update: async () => {
        throw new ManagementApiError(
          500,
          "/email-templates/welcome_email",
          "Server Error"
        );
      },
    });

    await expect(
      updateEmailTemplateRecord(api, "welcome_email", { template: "welcome_email" })
    ).rejects.toThrow(/500/);
  });

  it("throws on an unknown template name", async () => {
    await expect(
      updateEmailTemplateRecord(fakeApi({}), "not-a-real-template", {})
    ).rejects.toThrow(/Unknown email template/);
  });
});
