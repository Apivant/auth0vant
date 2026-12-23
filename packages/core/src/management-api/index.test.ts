import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createManagementApiClient } from "./index.js";
import { ManagementApiError } from "./api-client.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function makeResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return {
    ok: status < 400,
    status,
    headers: new Headers(headers),
    json: () => Promise.resolve(body),
  };
}

describe("createManagementApiClient", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  // This is the real end-to-end path a tenant-config command goes through (bootstrapTenant builds
  // the client with the token's real scopes) - everything else in this package's test suite
  // checks requireScopes and each namespace's defaultScopes in isolation, but this is what proves
  // the two are actually wired together, before a request ever reaches fetch().
  it("rejects a call the given scopes don't cover, without ever calling fetch", async () => {
    const api = createManagementApiClient({
      domain: "my-tenant.us.auth0.com",
      token: "fake-token",
      scopes: ["read:clients"],
    });

    await expect(api.clients.delete("abc123")).rejects.toThrow(
      "Missing required scope: delete:clients"
    );
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("allows a call the given scopes do cover", async () => {
    mockFetch.mockResolvedValue(makeResponse(undefined, 204));

    const api = createManagementApiClient({
      domain: "my-tenant.us.auth0.com",
      token: "fake-token",
      scopes: ["delete:clients"],
    });

    await expect(api.clients.delete("abc123")).resolves.toBeUndefined();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("skips the check entirely when scopes is omitted", async () => {
    mockFetch.mockResolvedValue(makeResponse(undefined, 204));

    const api = createManagementApiClient({
      domain: "my-tenant.us.auth0.com",
      token: "fake-token",
    });

    await expect(api.clients.delete("abc123")).resolves.toBeUndefined();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("throws a ManagementApiError carrying status, message, and the rest of the error body", async () => {
    mockFetch.mockResolvedValue(
      makeResponse(
        {
          statusCode: 404,
          error: "Not Found",
          message: "The client does not exist",
          errorCode: "inexistent_client",
        },
        404
      )
    );

    const api = createManagementApiClient({
      domain: "my-tenant.us.auth0.com",
      token: "fake-token",
    });

    const error = await api.clients.delete("abc123").catch((err: unknown) => err);

    expect(error).toBeInstanceOf(ManagementApiError);
    expect((error as ManagementApiError).status).toBe(404);
    expect((error as ManagementApiError).message).toContain("The client does not exist");
    expect((error as ManagementApiError).data).toEqual({
      statusCode: 404,
      error: "Not Found",
      message: "The client does not exist",
      errorCode: "inexistent_client",
    });
  });

  // Confirms request() actually retries a 429 end-to-end (real fetch + real response parsing),
  // not just that retryOn429's own unit tests pass in isolation - see retry.test.ts for the
  // backoff curve/retry-count logic itself.
  describe("429 retry", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("retries a 429 and succeeds once the API stops rate-limiting", async () => {
      mockFetch
        .mockResolvedValueOnce(makeResponse({ message: "Too Many Requests" }, 429))
        .mockResolvedValueOnce(makeResponse(undefined, 204));

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
      });

      const promise = api.clients.delete("abc123");
      await vi.runAllTimersAsync();

      await expect(promise).resolves.toBeUndefined();
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("gives up after maxRetries 429s and throws ManagementApiError", async () => {
      mockFetch.mockResolvedValue(makeResponse({ message: "Too Many Requests" }, 429));

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
        maxRetries: 1,
      });

      const promise = api.clients.delete("abc123");
      promise.catch(() => {}); // prevent an unhandled-rejection warning while timers advance
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow(ManagementApiError);
      expect(mockFetch).toHaveBeenCalledTimes(2); // the initial attempt + 1 retry
    });

    it("waits exactly until X-RateLimit-Reset instead of guessing a backoff", async () => {
      vi.setSystemTime(0);
      mockFetch
        .mockResolvedValueOnce(
          makeResponse({ message: "Too Many Requests" }, 429, {
            "x-ratelimit-limit": "10",
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": "5",
          })
        )
        .mockResolvedValueOnce(makeResponse(undefined, 204));

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
      });

      const promise = api.clients.delete("abc123");
      await vi.advanceTimersByTimeAsync(4999);
      expect(mockFetch).toHaveBeenCalledTimes(1); // still waiting for the reset

      await vi.advanceTimersByTimeAsync(1);
      await expect(promise).resolves.toBeUndefined();
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("proactive slow-down", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(0);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    // 20% of a limit of 10 is 2, so a response reporting 2 remaining crosses the threshold.
    it("pauses the next request until the bucket resets once remaining is 20% of limit", async () => {
      mockFetch
        .mockResolvedValueOnce(
          makeResponse(undefined, 204, {
            "x-ratelimit-limit": "10",
            "x-ratelimit-remaining": "2",
            "x-ratelimit-reset": "5",
          })
        )
        .mockResolvedValueOnce(makeResponse(undefined, 204));

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
      });

      await api.clients.delete("abc123");

      const secondCall = api.clients.delete("def456");
      await vi.advanceTimersByTimeAsync(4999);
      expect(mockFetch).toHaveBeenCalledTimes(1); // second request still paused

      await vi.advanceTimersByTimeAsync(1);
      await expect(secondCall).resolves.toBeUndefined();
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("does not pause while remaining is comfortably above the slow-down ratio", async () => {
      mockFetch.mockResolvedValue(
        makeResponse(undefined, 204, {
          "x-ratelimit-limit": "10",
          "x-ratelimit-remaining": "9",
          "x-ratelimit-reset": "5",
        })
      );

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
      });

      await api.clients.delete("abc123");
      await expect(api.clients.delete("def456")).resolves.toBeUndefined();
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    // Regression test for a real tenant (2026-12-22): a bucket this small (limit 2) means the
    // 20%-of-limit ratio alone never crosses the threshold until remaining is already 0, one
    // request too late - the absolute floor in isApproachingLimit (retry.ts) is what makes a
    // second sequential request to a tiny bucket pause instead of firing straight into a 429.
    it("pauses before a second sequential request against a very small bucket", async () => {
      mockFetch
        .mockResolvedValueOnce(
          makeResponse(undefined, 204, {
            "x-ratelimit-limit": "2",
            "x-ratelimit-remaining": "1",
            "x-ratelimit-reset": "5",
          })
        )
        .mockResolvedValueOnce(makeResponse(undefined, 204));

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
      });

      await api.clients.delete("abc123");

      const secondCall = api.clients.delete("def456");
      await vi.advanceTimersByTimeAsync(4999);
      expect(mockFetch).toHaveBeenCalledTimes(1); // second request paused, not fired blind

      await vi.advanceTimersByTimeAsync(1);
      await expect(secondCall).resolves.toBeUndefined();
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    // The actual bug this is a regression test for: a caller (e.g. pullEntity.ts's
    // mapWithConcurrency pool) can fire several requests before any of them gets a response back -
    // a check that only runs after a response arrives can't stop requests already in flight.
    // Firing three calls back-to-back without awaiting in between reproduces that same dispatch
    // order (each call runs synchronously up to its own first await before the next one starts).
    it("gates a concurrent burst off a single prior response, not just sequential calls", async () => {
      mockFetch
        .mockResolvedValueOnce(
          makeResponse(undefined, 204, {
            "x-ratelimit-limit": "10",
            "x-ratelimit-remaining": "3",
            "x-ratelimit-reset": "5",
          })
        )
        .mockResolvedValue(makeResponse(undefined, 204));

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
      });

      // Seed a known bucket state: remaining 3 of 10, just above the 20%-of-10 = 2 threshold.
      await api.clients.delete("seed");
      mockFetch.mockClear();

      // Dispatched together, the same way a concurrency pool fires several workers at once:
      // the 1st reservation decrements 3 -> 2 and fires immediately (not yet at the threshold);
      // the 2nd decrements 2 -> 1, crosses it, and pauses before firing; the 3rd, reserved in the
      // same synchronous burst, sees that pause already set and waits it out too.
      const burst = [
        api.clients.delete("a"),
        api.clients.delete("b"),
        api.clients.delete("c"),
      ];

      await vi.advanceTimersByTimeAsync(0);
      expect(mockFetch).toHaveBeenCalledTimes(1); // only the un-paused first request has fired

      await vi.advanceTimersByTimeAsync(5000);
      await Promise.all(burst);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    // Regression test: a 429 is often the *only* signal this process ever gets that the bucket is
    // empty (e.g. nothing successful has come back yet, or a whole concurrent batch got
    // rate-limited together) - excluding 429 data from lastKnownRateLimit meant every later
    // request kept firing blind into more 429s instead of learning from the one that already
    // happened, which was the actual real-world bug this is a test for.
    it("learns the bucket is empty from a 429 response alone, so the next request backs off instead of firing blind", async () => {
      vi.setSystemTime(0);
      mockFetch
        .mockResolvedValueOnce(
          makeResponse({ message: "Too Many Requests" }, 429, {
            "x-ratelimit-limit": "10",
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": "5",
          })
        )
        .mockResolvedValue(makeResponse(undefined, 204));

      const api = createManagementApiClient({
        domain: "my-tenant.us.auth0.com",
        token: "fake-token",
        maxRetries: 0, // only care about this failed call's effect on the next one, not its retry
      });

      await expect(api.clients.delete("first")).rejects.toThrow(ManagementApiError);
      mockFetch.mockClear();

      const secondCall = api.clients.delete("second");
      await vi.advanceTimersByTimeAsync(4999);
      expect(mockFetch).not.toHaveBeenCalled(); // paused before dispatching, not fired blind

      await vi.advanceTimersByTimeAsync(1);
      await expect(secondCall).resolves.toBeUndefined();
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });
});
