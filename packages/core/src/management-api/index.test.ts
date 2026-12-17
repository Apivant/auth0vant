import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createManagementApiClient } from "./index.js";
import { ManagementApiError } from "./api-client.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function makeResponse(body: unknown, status = 200) {
  return { ok: status < 400, status, json: () => Promise.resolve(body) };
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
  });
});
