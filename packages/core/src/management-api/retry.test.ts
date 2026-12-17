import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculateBackoffDelay, DEFAULT_MAX_RETRIES, retryOn429 } from "./retry.js";

describe("calculateBackoffDelay", () => {
  it("doubles the base delay per attempt, within the jitter range", () => {
    // attempt 1: base 500, window (501, 750]
    const attempt1 = calculateBackoffDelay(1);
    expect(attempt1).toBeGreaterThanOrEqual(501);
    expect(attempt1).toBeLessThanOrEqual(750);

    // attempt 2: base 1000, window (1001, 1250]
    const attempt2 = calculateBackoffDelay(2);
    expect(attempt2).toBeGreaterThanOrEqual(1001);
    expect(attempt2).toBeLessThanOrEqual(1250);
  });

  it("caps at the max delay once doubling would exceed it", () => {
    // attempt 6: base 500 * 2^5 = 16000, which would exceed the 10000ms cap
    expect(calculateBackoffDelay(6)).toBe(10000);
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
    expect(onRetry).toHaveBeenNthCalledWith(1, 1, expect.any(Number));
    expect(onRetry).toHaveBeenNthCalledWith(2, 2, expect.any(Number));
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
});
