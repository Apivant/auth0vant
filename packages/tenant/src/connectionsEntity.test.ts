import { describe, expect, it, vi } from "vitest";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getConnectionRecord,
  listConnectionsByStrategy,
  publishEnabledClients,
  syncEnabledClients,
} from "./connectionsEntity.js";

describe("getConnectionRecord", () => {
  it("merges the real enabled_clients (sorted) onto the plain record", async () => {
    const get = vi.fn().mockResolvedValue({ id: "con_1", name: "my-social" });
    const getEnabledClients = vi
      .fn()
      .mockResolvedValue([{ client_id: "cl_2" }, { client_id: "cl_1" }]);
    const api = {
      connections: { get, getEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(getConnectionRecord(api, "con_1")).resolves.toEqual({
      id: "con_1",
      name: "my-social",
      enabled_clients: ["cl_1", "cl_2"],
    });
  });

  it("sets enabled_clients to [] when nothing is enabled, rather than omitting it", async () => {
    const get = vi.fn().mockResolvedValue({ id: "con_1", name: "my-social" });
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const api = {
      connections: { get, getEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(getConnectionRecord(api, "con_1")).resolves.toEqual({
      id: "con_1",
      name: "my-social",
      enabled_clients: [],
    });
  });
});

describe("listConnectionsByStrategy", () => {
  it("keeps only matching connections, then re-fetches each one via getConnectionRecord", async () => {
    const list = vi.fn().mockResolvedValue([
      { id: "con_1", strategy: "auth0" },
      { id: "con_2", strategy: "google-oauth2" },
      { id: "con_3", strategy: "samlp" },
    ]);
    const get = vi.fn().mockImplementation((id: string) => Promise.resolve({ id }));
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const api = {
      connections: { list, get, getEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    const result = await listConnectionsByStrategy(
      api,
      (strategy) => strategy !== "auth0"
    );

    expect(result).toEqual([
      { id: "con_2", enabled_clients: [] },
      { id: "con_3", enabled_clients: [] },
    ]);
    expect(get).toHaveBeenCalledTimes(2);
    expect(get).not.toHaveBeenCalledWith("con_1");
  });

  it("never fires more than a handful of get()s at once, even for many connections", async () => {
    const list = vi.fn().mockResolvedValue(
      Array.from({ length: 20 }, (_, i) => ({
        id: `con_${i}`,
        strategy: "google-oauth2",
      }))
    );
    let active = 0;
    let maxActive = 0;
    const get = vi.fn().mockImplementation(async (id: string) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      return { id };
    });
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const api = {
      connections: { list, get, getEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    const result = await listConnectionsByStrategy(api, () => true);

    expect(result).toHaveLength(20);
    expect(maxActive).toBeLessThanOrEqual(5);
  });
});

describe("syncEnabledClients", () => {
  it("enables what's desired but not currently enabled, and disables what's enabled but not desired", async () => {
    const getEnabledClients = vi
      .fn()
      .mockResolvedValue([{ client_id: "cl_1" }, { client_id: "cl_2" }]);
    const updateEnabledClients = vi.fn().mockResolvedValue(undefined);
    const api = {
      connections: { getEnabledClients, updateEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    const result = await syncEnabledClients(api, "con_1", ["cl_2", "cl_3"]);

    expect(result).toEqual(["cl_2", "cl_3"]);
    expect(updateEnabledClients).toHaveBeenCalledTimes(1);
    const [, diff] = updateEnabledClients.mock.calls[0];
    expect(diff).toEqual(
      expect.arrayContaining([
        { client_id: "cl_3", status: true },
        { client_id: "cl_1", status: false },
      ])
    );
    expect(diff).toHaveLength(2);
  });

  it("sends no PATCH at all when the desired state already matches", async () => {
    const getEnabledClients = vi.fn().mockResolvedValue([{ client_id: "cl_1" }]);
    const updateEnabledClients = vi.fn();
    const api = {
      connections: { getEnabledClients, updateEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(syncEnabledClients(api, "con_1", ["cl_1"])).resolves.toEqual(["cl_1"]);
    expect(updateEnabledClients).not.toHaveBeenCalled();
  });

  it("chunks a diff larger than 50 entries into multiple sequential PATCH calls", async () => {
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const callOrder: number[] = [];
    const updateEnabledClients = vi.fn().mockImplementation(async () => {
      callOrder.push(callOrder.length);
      await new Promise((resolve) => setTimeout(resolve, 1));
    });
    const api = {
      connections: { getEnabledClients, updateEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    const desired = Array.from({ length: 120 }, (_, i) => `cl_${i}`);
    await syncEnabledClients(api, "con_1", desired);

    expect(updateEnabledClients).toHaveBeenCalledTimes(3);
    expect(updateEnabledClients.mock.calls[0][1]).toHaveLength(50);
    expect(updateEnabledClients.mock.calls[1][1]).toHaveLength(50);
    expect(updateEnabledClients.mock.calls[2][1]).toHaveLength(20);
    expect(callOrder).toEqual([0, 1, 2]); // sequential, not overlapping
  });
});

describe("publishEnabledClients", () => {
  it("does nothing, and returns undefined, when the record has no enabled_clients field", async () => {
    const updateEnabledClients = vi.fn();
    const api = {
      connections: { updateEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(
      publishEnabledClients(api, "con_1", { name: "my-social" })
    ).resolves.toBeUndefined();
    expect(updateEnabledClients).not.toHaveBeenCalled();
  });

  it("syncs an explicit empty array too - clearing enabled clients is a real instruction", async () => {
    const getEnabledClients = vi.fn().mockResolvedValue([{ client_id: "cl_1" }]);
    const updateEnabledClients = vi.fn().mockResolvedValue(undefined);
    const api = {
      connections: { getEnabledClients, updateEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(
      publishEnabledClients(api, "con_1", { enabled_clients: [] })
    ).resolves.toEqual({ enabled_clients: [] });
    expect(updateEnabledClients).toHaveBeenCalledWith("con_1", [
      { client_id: "cl_1", status: false },
    ]);
  });
});
