import { describe, expect, it } from "vitest";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  createFlowVaultConnectionRecord,
  updateFlowVaultConnectionRecord,
} from "./flowVaultConnectionsEntity.js";

type FakeNamespace = {
  create?: (...args: unknown[]) => Promise<unknown>;
  update?: (...args: unknown[]) => Promise<unknown>;
};

function fakeApi(flowVaultConnections: FakeNamespace): Auth0ManagementApiClient {
  return { flowVaultConnections } as unknown as Auth0ManagementApiClient;
}

describe("createFlowVaultConnectionRecord", () => {
  it("restores the local setup onto create()'s response - the API never echoes it back", async () => {
    const api = fakeApi({
      create: async () => ({
        id: "con_123",
        name: "My Connection",
        app_id: "SLACK",
      }),
    });

    await expect(
      createFlowVaultConnectionRecord(api, {
        name: "My Connection",
        app_id: "SLACK",
        setup: { type: "OAUTH_APP", access_token: "a-token" },
      })
    ).resolves.toEqual({
      id: "con_123",
      name: "My Connection",
      app_id: "SLACK",
      setup: { type: "OAUTH_APP", access_token: "a-token" },
    });
  });

  it("leaves the response alone when the local record has no setup yet", async () => {
    const api = fakeApi({
      create: async () => ({ id: "con_123", name: "My Connection", app_id: "SLACK" }),
    });

    await expect(
      createFlowVaultConnectionRecord(api, { name: "My Connection", app_id: "SLACK" })
    ).resolves.toEqual({ id: "con_123", name: "My Connection", app_id: "SLACK" });
  });
});

describe("updateFlowVaultConnectionRecord", () => {
  it("restores the local setup onto update()'s response", async () => {
    const api = fakeApi({
      update: async () => ({ id: "con_123", name: "Renamed" }),
    });

    await expect(
      updateFlowVaultConnectionRecord(api, "con_123", {
        name: "Renamed",
        setup: { type: "OAUTH_APP", access_token: "a-new-token" },
      })
    ).resolves.toEqual({
      id: "con_123",
      name: "Renamed",
      setup: { type: "OAUTH_APP", access_token: "a-new-token" },
    });
  });
});
