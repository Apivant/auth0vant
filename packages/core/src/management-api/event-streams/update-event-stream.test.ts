import { describe, expect, it } from "vitest";
import { buildUpdateEventStreamRequest } from "./update-event-stream.js";

describe("buildUpdateEventStreamRequest", () => {
  it("strips fields the API sets itself", () => {
    const request = buildUpdateEventStreamRequest("es_abc123", {
      id: "es_abc123",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      name: "Renamed",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "Renamed" });
  });

  it("drops an eventbridge destination entirely, rather than resending a shape update can't accept", () => {
    const request = buildUpdateEventStreamRequest("es_abc123", {
      name: "Renamed",
      destination: {
        type: "eventbridge",
        configuration: { aws_account_id: "123456789012", aws_region: "us-east-1" },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    });

    expect(request.body).toEqual({ name: "Renamed" });
  });

  it("keeps a webhook destination, including its write-only secret field", () => {
    const request = buildUpdateEventStreamRequest("es_abc123", {
      destination: {
        type: "webhook",
        configuration: {
          webhook_endpoint: "https://example.com/hook",
          webhook_authorization: { method: "basic", username: "svc", password: "secret" },
        },
      },
    });

    expect(request.body).toEqual({
      destination: {
        type: "webhook",
        configuration: {
          webhook_endpoint: "https://example.com/hook",
          webhook_authorization: { method: "basic", username: "svc", password: "secret" },
        },
      },
    });
  });

  it("drops an action destination entirely - confirmed by a real 400 against a real tenant", () => {
    const request = buildUpdateEventStreamRequest("es_abc123", {
      name: "Renamed",
      destination: {
        type: "action",
        configuration: { action_id: "action_abc123" },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    });

    expect(request.body).toEqual({ name: "Renamed" });
  });

  it("builds the request with the right method and path", () => {
    const request = buildUpdateEventStreamRequest("es_abc123", { name: "Renamed" });

    expect(request.method).toBe("PATCH");
    expect(request.path).toBe("/event-streams/es_abc123");
  });
});
