import { describe, expect, it } from "vitest";
import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getPhoneProviderRecord,
  updatePhoneProviderRecord,
} from "./phoneProviderEntity.js";

type FakeNamespace = {
  list?: (...args: unknown[]) => Promise<unknown>;
  create?: (...args: unknown[]) => Promise<unknown>;
  update?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(phoneProvider: FakeNamespace): Auth0ManagementApiClient {
  return { phoneProvider } as unknown as Auth0ManagementApiClient;
}

describe("getPhoneProviderRecord", () => {
  it("returns the first (only) provider from list()", async () => {
    const api = fakeApi({
      list: async () => [{ id: "pp_123", name: "twilio" }],
    });

    await expect(getPhoneProviderRecord(api)).resolves.toEqual({
      id: "pp_123",
      name: "twilio",
    });
  });

  it("throws a synthesized 404 when list() comes back empty", async () => {
    const api = fakeApi({ list: async () => [] });

    await expect(getPhoneProviderRecord(api)).rejects.toThrow(ManagementApiError);
    await expect(getPhoneProviderRecord(api)).rejects.toMatchObject({ status: 404 });
  });
});

describe("updatePhoneProviderRecord", () => {
  it("calls create() when no provider exists yet", async () => {
    const createCalls: unknown[] = [];
    const api = fakeApi({
      list: async () => [],
      create: async (body) => {
        createCalls.push(body);
        return { id: "pp_new", ...(body as Record<string, unknown>) };
      },
    });

    await expect(
      updatePhoneProviderRecord(api, {
        name: "twilio",
        credentials: { auth_token: "real-token" },
      })
    ).resolves.toEqual({
      id: "pp_new",
      name: "twilio",
      credentials: { auth_token: "real-token" },
    });

    expect(createCalls).toEqual([
      { name: "twilio", credentials: { auth_token: "real-token" } },
    ]);
  });

  it("calls update() with the existing provider's own id when one already exists, stripping the local file's own id", async () => {
    const updateCalls: unknown[] = [];
    const api = fakeApi({
      list: async () => [{ id: "pp_existing", name: "twilio" }],
      update: async (id, body) => {
        updateCalls.push({ id, body });
        return { id, ...(body as Record<string, unknown>) };
      },
    });

    await updatePhoneProviderRecord(api, {
      id: "pp_existing",
      name: "twilio",
      disabled: true,
      credentials: { auth_token: "real-token" },
    });

    expect(updateCalls).toEqual([
      {
        id: "pp_existing",
        body: {
          name: "twilio",
          disabled: true,
          credentials: { auth_token: "real-token" },
        },
      },
    ]);
  });

  it("strips a blank credential sub-field before sending", async () => {
    const updateCalls: unknown[] = [];
    const api = fakeApi({
      list: async () => [{ id: "pp_existing", name: "twilio" }],
      update: async (id, body) => {
        updateCalls.push({ id, body });
        return { id, ...(body as Record<string, unknown>) };
      },
    });

    await updatePhoneProviderRecord(api, {
      name: "twilio",
      credentials: { auth_token: "" },
    });

    expect(updateCalls).toEqual([
      { id: "pp_existing", body: { name: "twilio", credentials: {} } },
    ]);
  });

  it("leaves a custom provider's empty credentials object alone - a legitimate complete value", async () => {
    const updateCalls: unknown[] = [];
    const api = fakeApi({
      list: async () => [{ id: "pp_existing", name: "custom" }],
      update: async (id, body) => {
        updateCalls.push({ id, body });
        return { id, ...(body as Record<string, unknown>) };
      },
    });

    await updatePhoneProviderRecord(api, { name: "custom", credentials: {} });

    expect(updateCalls).toEqual([
      { id: "pp_existing", body: { name: "custom", credentials: {} } },
    ]);
  });

  it("leaves a record with no credentials field at all alone", async () => {
    const updateCalls: unknown[] = [];
    const api = fakeApi({
      list: async () => [{ id: "pp_existing", name: "twilio" }],
      update: async (id, body) => {
        updateCalls.push({ id, body });
        return { id, ...(body as Record<string, unknown>) };
      },
    });

    await updatePhoneProviderRecord(api, { disabled: true });

    expect(updateCalls).toEqual([{ id: "pp_existing", body: { disabled: true } }]);
  });

  it("restores whatever credentials were sent wholesale, since the response never echoes any of it back", async () => {
    const api = fakeApi({
      list: async () => [{ id: "pp_existing", name: "twilio" }],
      // The real API never returns a "credentials" field at all, not even a masked subset.
      update: async (id) => ({ id, name: "twilio", disabled: false }),
    });

    await expect(
      updatePhoneProviderRecord(api, {
        name: "twilio",
        credentials: { auth_token: "##TWILIO_AUTH_TOKEN##" },
      })
    ).resolves.toEqual({
      id: "pp_existing",
      name: "twilio",
      disabled: false,
      credentials: { auth_token: "##TWILIO_AUTH_TOKEN##" },
    });
  });
});
