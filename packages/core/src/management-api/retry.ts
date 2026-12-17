// Retry-with-backoff for Auth0 Management API rate limiting (HTTP 429). This repo's api-client.ts
// talks to the Management API directly via fetch rather than through the `auth0` npm package's
// ManagementClient (see ./AGENTS.md - that package is used only for its TypeScript types), so
// there's no SDK-level retry to inherit - this reimplements it.
//
// The numbers and shape mirror the SDK's own retry() (node_modules/auth0/dist/cjs/lib/retry.js),
// read directly rather than guessed from Auth0's rate-limit docs (see ../AGENTS.md's "verify
// against actual current source" - the SDK's real behavior is pure exponential backoff with
// jitter, blind to the X-RateLimit-* response headers, not header-driven wait-until-reset).

const BASE_DELAY_MS = 500;
const MAX_JITTER_MS = 250;
const MAX_DELAY_MS = 10000;
export const DEFAULT_MAX_RETRIES = 3;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min) + min);
}

// Doubles from BASE_DELAY_MS per attempt, jitters by up to MAX_JITTER_MS, caps at MAX_DELAY_MS -
// exported separately from retryOn429 below so the curve itself is testable without faking
// timers/randomness through a whole retry loop.
export function calculateBackoffDelay(attempt: number): number {
  const wait = BASE_DELAY_MS * 2 ** (attempt - 1);
  return Math.min(randomInt(wait + 1, wait + MAX_JITTER_MS), MAX_DELAY_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Retries `action` while it rejects with a `{ status: 429 }`-shaped error (duck-typed rather than
// importing ManagementApiError, to avoid a circular import with api-client.ts, which imports this
// module), up to maxRetries times. Any other error, or a 429 on the last allowed attempt,
// propagates as-is.
export async function retryOn429<T>(
  action: () => Promise<T>,
  options: {
    maxRetries?: number;
    onRetry?: (attempt: number, delayMs: number) => void;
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
      const delayMs = calculateBackoffDelay(attempt);
      options.onRetry?.(attempt, delayMs);
      await sleep(delayMs);
    }
  }
}
