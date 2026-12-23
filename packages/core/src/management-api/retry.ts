// Rate-limit handling for the Auth0 Management API, following Auth0's own published guidance:
// https://auth0.com/docs/troubleshoot/customer-support/operational-policies/rate-limit-policy/rate-limit-use-cases
//
// Every Management API response carries three headers describing the caller's current rate-limit
// bucket:
//   X-RateLimit-Limit      - the bucket's total capacity
//   X-RateLimit-Remaining  - requests left in the current bucket
//   X-RateLimit-Reset      - UNIX timestamp (seconds) when the bucket refills
//
// Auth0's own systems log an internal `api_limit_warning` event once a bucket is 80% consumed
// (20% remaining) - SLOW_DOWN_REMAINING_RATIO below matches that same threshold, so a caller
// starts pausing at the same point Auth0 itself considers "getting close." On an actual 429,
// Auth0 doesn't document a `Retry-After` header - the documented recovery path is to wait until
// `X-RateLimit-Reset`, which is what retryOn429 does below instead of guessing a backoff curve.

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetEpochSeconds: number;
}

export const SLOW_DOWN_REMAINING_RATIO = 0.2;
// A percentage alone breaks down for a small bucket - 20% of a limit of 2 rounds to 0, so the
// ratio check alone would never fire until remaining is already 0 (one request too late:
// confirmed against a real tenant 2026-12-22, `/prompts/{prompt}/partials` 429ing on the very
// next sequential request with no warning beforehand, after a bucket this size). This absolute
// floor - "1 or fewer left is always worth pausing for, regardless of the bucket's total size" -
// catches that case without needing to know how small a given endpoint's bucket actually is.
export const SLOW_DOWN_REMAINING_FLOOR = 1;
export const DEFAULT_MAX_RETRIES = 3;

function parseNonNegativeInt(value: string | null): number | undefined {
  if (value === null) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

// Returns undefined when any of the three headers is missing or unparsable, rather than a
// partially-filled result - callers fall back to blind backoff in that case (see retryOn429).
export function parseRateLimitHeaders(headers: Headers): RateLimitInfo | undefined {
  const limit = parseNonNegativeInt(headers.get("x-ratelimit-limit"));
  const remaining = parseNonNegativeInt(headers.get("x-ratelimit-remaining"));
  const resetEpochSeconds = parseNonNegativeInt(headers.get("x-ratelimit-reset"));
  if (limit === undefined || remaining === undefined || resetEpochSeconds === undefined) {
    return undefined;
  }
  return { limit, remaining, resetEpochSeconds };
}

export function millisecondsUntilReset(info: RateLimitInfo, nowMs = Date.now()): number {
  return Math.max(0, info.resetEpochSeconds * 1000 - nowMs);
}

export function isApproachingLimit(info: RateLimitInfo): boolean {
  if (info.limit <= 0) return false; // nothing to compare remaining against
  if (info.remaining <= SLOW_DOWN_REMAINING_FLOOR) return true;
  return info.remaining / info.limit <= SLOW_DOWN_REMAINING_RATIO;
}

// Fallback curve, used only when a 429 arrives without parsable rate-limit headers (so there's no
// reset time to wait for) - Auth0 always sends these headers per its own docs, so this is a
// defensive last resort rather than the primary strategy.
const FALLBACK_BASE_DELAY_MS = 500;
const FALLBACK_MAX_JITTER_MS = 250;
const FALLBACK_MAX_DELAY_MS = 10000;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min) + min);
}

export function calculateFallbackBackoffDelay(attempt: number): number {
  const wait = FALLBACK_BASE_DELAY_MS * 2 ** (attempt - 1);
  return Math.min(
    randomInt(wait + 1, wait + FALLBACK_MAX_JITTER_MS),
    FALLBACK_MAX_DELAY_MS
  );
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Retries `action` while it rejects with a `{ status: 429 }`-shaped error (duck-typed rather than
// importing ManagementApiError, to avoid a circular import with api-client.ts, which imports this
// module), up to maxRetries times. When the rejection also carries a `rateLimit` (set by
// api-client.ts from the 429 response's own headers), the wait is exactly the time until that
// bucket resets; otherwise it falls back to calculateFallbackBackoffDelay. Any other error, or a
// 429 on the last allowed attempt, propagates as-is.
export async function retryOn429<T>(
  action: () => Promise<T>,
  options: {
    maxRetries?: number;
    onRetry?: (attempt: number, delayMs: number, rateLimit?: RateLimitInfo) => void;
  } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  let attempt = 0;

  for (;;) {
    try {
      return await action();
    } catch (err) {
      const status = (err as { status?: unknown }).status;
      if (status !== 429 || attempt >= maxRetries) throw err;
      attempt += 1;
      const rateLimit = (err as { rateLimit?: RateLimitInfo }).rateLimit;
      const delayMs = rateLimit
        ? millisecondsUntilReset(rateLimit)
        : calculateFallbackBackoffDelay(attempt);
      options.onRetry?.(attempt, delayMs, rateLimit);
      await sleep(delayMs);
    }
  }
}
