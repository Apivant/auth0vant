import { describe, expect, it, vi } from "vitest";
import type { ManagementApiClient } from "../api-client.js";
import { createEventStreamsNamespace } from "./index.js";

const rawEventStream = {
  id: "es_abc123",
  name: "My Stream",
  subscriptions: [{ event_type: "user.created" }],
  destination: { type: "action", configuration: { action_id: "action_abc123" } },
  status: "enabled",
};

function createFakeClient(response: unknown): ManagementApiClient {
  return { request: vi.fn().mockResolvedValue(response) };
}

describe("createEventStreamsNamespace", () => {
  it("get() returns the raw event stream", async () => {
    const eventStreams = createEventStreamsNamespace(createFakeClient(rawEventStream));

    await expect(eventStreams.get("es_abc123")).resolves.toEqual(rawEventStream);
  });

  it("list() unwraps the { eventStreams } envelope - passing take always triggers it", async () => {
    const request = vi.fn().mockResolvedValue({ eventStreams: [rawEventStream] });
    const eventStreams = createEventStreamsNamespace({ request });

    await expect(eventStreams.list()).resolves.toEqual([rawEventStream]);
  });

  it("list() treats a response with no eventStreams key as empty, not a crash", async () => {
    const request = vi.fn().mockResolvedValue({});
    const eventStreams = createEventStreamsNamespace({ request });

    await expect(eventStreams.list()).resolves.toEqual([]);
  });

  it("list() walks every page using the API's own opaque next cursor", async () => {
    const firstPage = Array.from({ length: 50 }, (_, i) => ({
      ...rawEventStream,
      id: `es_${i}`,
    }));
    const secondPage = [{ ...rawEventStream, id: "es_50" }];
    const request = vi
      .fn()
      .mockResolvedValueOnce({ eventStreams: firstPage, next: "opaque-cursor-token" })
      .mockResolvedValueOnce({ eventStreams: secondPage });
    const eventStreams = createEventStreamsNamespace({ request });

    const result = await eventStreams.list({ take: 50 });

    expect(result).toHaveLength(51);
    expect(request).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ query: expect.objectContaining({ from: undefined }) })
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        query: expect.objectContaining({ from: "opaque-cursor-token" }),
      })
    );
  });

  describe("scopes", () => {
    it("skips the check on every method when scopes is omitted", async () => {
      const eventStreams = createEventStreamsNamespace(createFakeClient(rawEventStream));

      await expect(eventStreams.get("es_abc123")).resolves.toBeDefined();
      await expect(
        eventStreams.create({
          destination: { type: "action", configuration: { action_id: "action_abc123" } },
        })
      ).resolves.toBeDefined();
      await expect(
        eventStreams.update("es_abc123", { name: "Renamed" })
      ).resolves.toBeDefined();
      await expect(eventStreams.delete("es_abc123")).resolves.toBeDefined();
    });

    it("rejects each method when the given scopes are missing what it needs", async () => {
      const eventStreams = createEventStreamsNamespace({ request: vi.fn() });

      await expect(eventStreams.get("es_abc123", [])).rejects.toThrow(
        "Missing required scope: read:event_streams"
      );
      await expect(
        eventStreams.create(
          {
            destination: {
              type: "action",
              configuration: { action_id: "action_abc123" },
            },
          },
          []
        )
      ).rejects.toThrow("Missing required scope: create:event_streams");
      await expect(
        eventStreams.update("es_abc123", { name: "Renamed" }, [])
      ).rejects.toThrow("Missing required scope: update:event_streams");
      await expect(eventStreams.delete("es_abc123", [])).rejects.toThrow(
        "Missing required scope: delete:event_streams"
      );
    });
  });

  describe("defaultScopes", () => {
    it("checks a call against defaultScopes when the per-call scopes argument is omitted", async () => {
      const eventStreams = createEventStreamsNamespace({ request: vi.fn() }, []);

      await expect(eventStreams.get("es_abc123")).rejects.toThrow(
        "Missing required scope: read:event_streams"
      );
    });

    it("lets an explicit per-call scopes argument override defaultScopes", async () => {
      const request = vi.fn().mockResolvedValue(rawEventStream);
      const eventStreams = createEventStreamsNamespace({ request }, []);

      await expect(
        eventStreams.get("es_abc123", ["read:event_streams"])
      ).resolves.toBeDefined();
    });
  });
});
