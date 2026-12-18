import { describe, expect, it } from "vitest";
import { buildCreateEventStreamRequest } from "./create-event-stream.js";

describe("buildCreateEventStreamRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateEventStreamRequest({
      id: "es_should-never-be-sent",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      destination: { type: "action", configuration: { action_id: "action_abc123" } },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      destination: { type: "action", configuration: { action_id: "action_abc123" } },
    });
  });

  it("builds a webhook destination with its write-only secret field intact", () => {
    const request = buildCreateEventStreamRequest({
      name: "My Stream",
      subscriptions: [{ event_type: "user.created" }],
      destination: {
        type: "webhook",
        configuration: {
          webhook_endpoint: "https://example.com/hook",
          webhook_authorization: {
            method: "bearer",
            token: "##EVENT_STREAM_WEBHOOK_BEARER_TOKEN##",
          },
        },
      },
      status: "enabled",
    });

    expect(request.body).toEqual({
      name: "My Stream",
      subscriptions: [{ event_type: "user.created" }],
      destination: {
        type: "webhook",
        configuration: {
          webhook_endpoint: "https://example.com/hook",
          webhook_authorization: {
            method: "bearer",
            token: "##EVENT_STREAM_WEBHOOK_BEARER_TOKEN##",
          },
        },
      },
      status: "enabled",
    });
  });

  it("builds the request with the right method and path", () => {
    const request = buildCreateEventStreamRequest({
      destination: { type: "action", configuration: { action_id: "action_abc123" } },
    });

    expect(request.method).toBe("POST");
    expect(request.path).toBe("/event-streams");
  });
});
