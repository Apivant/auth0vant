import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { updateEmailProviderRecord } from "./emailProviderEntity.js";

type FakeNamespace = {
  update?: (...args: unknown[]) => Promise<unknown>;
  create?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(emailProvider: FakeNamespace): Auth0ManagementApiClient {
  return { emailProvider } as unknown as Auth0ManagementApiClient;
}

describe("updateEmailProviderRecord", () => {
  it("calls update() and returns its response when the provider already exists", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      update: async (body) => {
        calls.push(body);
        return { name: "smtp", enabled: true, ...(body as Record<string, unknown>) };
      },
    });

    await expect(
      updateEmailProviderRecord(api, {
        name: "smtp",
        enabled: true,
        credentials: { smtp_host: "smtp.example.com" },
      })
    ).resolves.toEqual({
      name: "smtp",
      enabled: true,
      credentials: { smtp_host: "smtp.example.com" },
    });

    expect(calls).toEqual([
      { name: "smtp", enabled: true, credentials: { smtp_host: "smtp.example.com" } },
    ]);
  });

  it("falls back to create() when update() 404s (never configured on the tenant yet)", async () => {
    const createCalls: unknown[] = [];
    const api = fakeApi({
      update: async () => {
        throw new ManagementApiError(404, "/emails/provider", "Not Found");
      },
      create: async (body) => {
        createCalls.push(body);
        return body as Record<string, unknown>;
      },
    });

    await expect(
      updateEmailProviderRecord(api, {
        name: "smtp",
        credentials: { api_key: "real-key" },
      })
    ).resolves.toEqual({ name: "smtp", credentials: { api_key: "real-key" } });

    expect(createCalls).toEqual([{ name: "smtp", credentials: { api_key: "real-key" } }]);
  });

  it("doesn't swallow an update() error that isn't a 404", async () => {
    const api = fakeApi({
      update: async () => {
        throw new ManagementApiError(500, "/emails/provider", "Server Error");
      },
    });

    await expect(updateEmailProviderRecord(api, { name: "smtp" })).rejects.toThrow(/500/);
  });

  it("merges the credentials just sent back over the response's own write-only-stripped credentials", async () => {
    const api = fakeApi({
      // The API never echoes back the secret itself - only non-secret identifying fields.
      update: async () => ({
        name: "smtp",
        enabled: true,
        credentials: { smtp_host: "smtp.example.com", smtp_user: "user@example.com" },
      }),
    });

    await expect(
      updateEmailProviderRecord(api, {
        name: "smtp",
        enabled: true,
        credentials: {
          smtp_host: "smtp.example.com",
          smtp_user: "user@example.com",
          smtp_pass: "##SMTP_PASSWORD##",
        },
      })
    ).resolves.toEqual({
      name: "smtp",
      enabled: true,
      credentials: {
        smtp_host: "smtp.example.com",
        smtp_user: "user@example.com",
        smtp_pass: "##SMTP_PASSWORD##",
      },
    });
  });

  it("doesn't add a credentials field at all when nothing was sent", async () => {
    const api = fakeApi({
      update: async () => ({ name: "smtp", enabled: false }),
    });

    await expect(
      updateEmailProviderRecord(api, { name: "smtp", enabled: false })
    ).resolves.toEqual({ name: "smtp", enabled: false });
  });

  it("strips a blank credential sub-field before sending, but keeps the real ones", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      update: async (body) => {
        calls.push(body);
        return { name: "smtp", credentials: { smtp_host: "smtp.example.com" } };
      },
    });

    await updateEmailProviderRecord(api, {
      name: "smtp",
      credentials: { smtp_host: "smtp.example.com", smtp_pass: "" },
    });

    expect(calls).toEqual([
      { name: "smtp", credentials: { smtp_host: "smtp.example.com" } },
    ]);
  });

  it("omits credentials from the request entirely when every sub-field is blank, but still updates other fields", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      update: async (body) => {
        calls.push(body);
        return { name: "smtp", enabled: false };
      },
    });

    await updateEmailProviderRecord(api, {
      name: "smtp",
      enabled: false,
      credentials: { api_key: "" },
    });

    // No "credentials" key at all - sending {} (or blank sub-fields) would reset the tenant's
    // real credentials, a real Auth0 API behavior (see this file's own comment).
    expect(calls).toEqual([{ name: "smtp", enabled: false }]);
  });

  it("omits credentials from the request entirely when it was never present at all", async () => {
    const calls: unknown[] = [];
    const api = fakeApi({
      update: async (body) => {
        calls.push(body);
        return { name: "smtp", default_from_address: "new@example.com" };
      },
    });

    await updateEmailProviderRecord(api, {
      name: "smtp",
      default_from_address: "new@example.com",
    });

    expect(calls).toEqual([{ name: "smtp", default_from_address: "new@example.com" }]);
  });

  it("leaves the local file's own credentials exactly as they were when nothing was sent for them, rather than reintroducing the response's write-only-stripped view", async () => {
    const api = fakeApi({
      // Even though nothing was sent for credentials, a real tenant's GET/PATCH response still
      // reflects whatever non-secret fields are actually configured there - this must not leak
      // into the local file when nothing was actually sent for that field.
      update: async () => ({
        name: "smtp",
        default_from_address: "new@example.com",
        credentials: { smtp_host: "smtp.example.com", smtp_user: "user@example.com" },
      }),
    });

    await expect(
      updateEmailProviderRecord(api, {
        name: "smtp",
        default_from_address: "new@example.com",
        credentials: { api_key: "" },
      })
    ).resolves.toEqual({
      name: "smtp",
      default_from_address: "new@example.com",
      credentials: { api_key: "" },
    });
  });
});
