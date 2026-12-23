import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  calculateFallbackBackoffDelay,
  DEFAULT_MAX_RETRIES,
  isApproachingLimit,
  millisecondsUntilReset,
  parseRateLimitHeaders,
  retryOn429,
  type RateLimitInfo,
} from "./retry.js";

function headersWith(
  overrides: Partial<
    Record<"x-ratelimit-limit" | "x-ratelimit-remaining" | "x-ratelimit-reset", string>
  >
): Headers {
  return new Headers(overrides);
}

describe("parseRateLimitHeaders", () => {
  it("reads limit, remaining, and reset off the response headers", () => {
    const headers = headersWith({
      "x-ratelimit-limit": "10",
      "x-ratelimit-remaining": "2",
      "x-ratelimit-reset": "1700000000",
    });

    expect(parseRateLimitHeaders(headers)).toEqual({
      limit: 10,
      remaining: 2,
      resetEpochSeconds: 1700000000,
    });
  });

  it("returns undefined when any header is missing", () => {
    const headers = headersWith({
      "x-ratelimit-limit": "10",
      "x-ratelimit-remaining": "2",
    });

    expect(parseRateLimitHeaders(headers)).toBeUndefined();
  });

  it("returns undefined when a header isn't a valid non-negative number", () => {
    const headers = headersWith({
      "x-ratelimit-limit": "10",
      "x-ratelimit-remaining": "not-a-number",
      "x-ratelimit-reset": "1700000000",
    });

    expect(parseRateLimitHeaders(headers)).toBeUndefined();
  });
});

describe("millisecondsUntilReset", () => {
  it("returns the gap between now and the reset timestamp, in milliseconds", () => {
    const info: RateLimitInfo = {
      limit: 10,
      remaining: 0,
      resetEpochSeconds: 1700000010,
    };

    expect(millisecondsUntilReset(info, 1700000000 * 1000)).toBe(10000);
  });

  it("never goes negative when the reset time has already passed", () => {
    const info: RateLimitInfo = {
      limit: 10,
      remaining: 0,
      resetEpochSeconds: 1700000000,
    };

    expect(millisecondsUntilReset(info, 1700000010 * 1000)).toBe(0);
  });
});

describe("isApproachingLimit", () => {
  it("is true once remaining drops to the slow-down ratio of limit", () => {
    expect(isApproachingLimit({ limit: 10, remaining: 2, resetEpochSeconds: 0 })).toBe(
      true
    );
  });

  it("is false while remaining is still above the slow-down ratio", () => {
    expect(isApproachingLimit({ limit: 10, remaining: 3, resetEpochSeconds: 0 })).toBe(
      false
    );
  });

  it("is false when limit is 0, rather than dividing by zero", () => {
    expect(isApproachingLimit({ limit: 0, remaining: 0, resetEpochSeconds: 0 })).toBe(
      false
    );
  });

  // The ratio alone breaks down for a small bucket - 20% of a limit of 2 rounds to 0, so without
  // this floor, isApproachingLimit would never fire until remaining is already 0 (one request too
  // late). Confirmed against a real tenant: `/prompts/{prompt}/partials` 429ing on the very next
  // sequential request with no warning beforehand, consistent with a bucket this size.
  it("is true once remaining drops to 1 or fewer, even if that's still a high ratio of a small limit", () => {
    expect(isApproachingLimit({ limit: 2, remaining: 1, resetEpochSeconds: 0 })).toBe(
      true
    );
  });

  it("is false for a small limit while remaining is still above the floor", () => {
    expect(isApproachingLimit({ limit: 2, remaining: 2, resetEpochSeconds: 0 })).toBe(
      false
    );
  });
});

describe("calculateFallbackBackoffDelay", () => {
  it("doubles the base delay per attempt, within the jitter range", () => {
    // attempt 1: base 500, window (501, 750]
    const attempt1 = calculateFallbackBackoffDelay(1);
    expect(attempt1).toBeGreaterThanOrEqual(501);
    expect(attempt1).toBeLessThanOrEqual(750);

    // attempt 2: base 1000, window (1001, 1250]
    const attempt2 = calculateFallbackBackoffDelay(2);
    expect(attempt2).toBeGreaterThanOrEqual(1001);
    expect(attempt2).toBeLessThanOrEqual(1250);
  });

  it("caps at the max delay once doubling would exceed it", () => {
    // attempt 6: base 500 * 2^5 = 16000, which would exceed the 10000ms cap
    expect(calculateFallbackBackoffDelay(6)).toBe(10000);
  });
});

describe("retryOn429", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the result on first success without retrying", async () => {
    const action = vi.fn().mockResolvedValue("ok");

    const result = await retryOn429(action);

    expect(result).toBe("ok");
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("retries on a 429 and succeeds once the action stops failing", async () => {
    const action = vi
      .fn()
      .mockRejectedValueOnce({ status: 429 })
      .mockRejectedValueOnce({ status: 429 })
      .mockResolvedValue("ok");
    const onRetry = vi.fn();

    const promise = retryOn429(action, { onRetry });
    await vi.runAllTimersAsync();

    await expect(promise).resolves.toBe("ok");
    expect(action).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenNthCalledWith(1, 1, expect.any(Number), undefined);
    expect(onRetry).toHaveBeenNthCalledWith(2, 2, expect.any(Number), undefined);
  });

  it("gives up and throws after maxRetries 429s", async () => {
    const error = { status: 429 };
    const action = vi.fn().mockRejectedValue(error);

    const promise = retryOn429(action, { maxRetries: 2 });
    promise.catch(() => {}); // prevent an unhandled-rejection warning while timers advance
    await vi.runAllTimersAsync();

    await expect(promise).rejects.toBe(error);
    expect(action).toHaveBeenCalledTimes(3); // the initial attempt + 2 retries
  });

  it("does not retry a non-429 error", async () => {
    const error = { status: 500 };
    const action = vi.fn().mockRejectedValue(error);

    await expect(retryOn429(action)).rejects.toBe(error);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("defaults maxRetries to DEFAULT_MAX_RETRIES", async () => {
    const action = vi.fn().mockRejectedValue({ status: 429 });

    const promise = retryOn429(action);
    promise.catch(() => {});
    await vi.runAllTimersAsync();

    await expect(promise).rejects.toEqual({ status: 429 });
    expect(action).toHaveBeenCalledTimes(DEFAULT_MAX_RETRIES + 1);
  });

  it("waits exactly until the bucket resets when the error carries rateLimit info", async () => {
    const rateLimit: RateLimitInfo = { limit: 10, remaining: 0, resetEpochSeconds: 0 };
    vi.setSystemTime(0);
    const error = { status: 429, rateLimit: { ...rateLimit, resetEpochSeconds: 5 } };
    const action = vi.fn().mockRejectedValueOnce(error).mockResolvedValue("ok");
    const onRetry = vi.fn();

    const promise = retryOn429(action, { onRetry });
    await vi.runAllTimersAsync();

    await expect(promise).resolves.toBe("ok");
    expect(onRetry).toHaveBeenCalledWith(1, 5000, error.rateLimit);
  });
});
