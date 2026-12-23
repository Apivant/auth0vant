// The shared, mechanical executor for every Management API call. It holds the domain/token so
// callers never pass them per call, and knows how to turn a request descriptor into an HTTP call
// (base URL, auth header, query serialization, response/error parsing). It knows nothing about
// what any particular endpoint means or any Auth0-specific rules - that's the entity modules'
// job (see clients/), which build descriptors for this client to execute.
//
// Every call goes through the same rate-limit handling (see retry.ts), so every entity
// namespace's get/list/create/update/delete gets it for free - nothing above this layer needs to
// know it happens:
//   - Proactively: reserveBucketSlot() below runs *before* every dispatch (not just after a
//     response comes back), gated on the X-RateLimit-* headers from the most recent response -
//     429s included, since a 429 is often the only signal this process ever gets that the bucket
//     is empty (see the comment on lastKnownRateLimit below). Once estimated remaining drops to
//     SLOW_DOWN_REMAINING_RATIO of limit, it pauses until that bucket resets before letting the
//     request go out, logging why. Checking before dispatch rather than after matters for
//     concurrent bursts (e.g. mapWithConcurrency firing several requests at once) - a check that
//     only runs after a response arrives can't stop requests that were already in flight before
//     any of them saw the bucket was low; this one can, because the reservation itself (see
//     reserveBucketSlot) is synchronous per call, so concurrent dispatches decrement the same
//     estimate one at a time rather than all reading the same stale count.
//   - Reactively: a 429 is still retried using the response's own X-RateLimit-Reset to know
//     exactly how long to wait, rather than a blind exponential-backoff guess that might be
//     shorter than the bucket's real reset window (and so just 429s again) - a backstop for
//     whatever the proactive estimate above didn't catch (notably: the very first requests of a
//     run, before anything is known about the bucket at all).

import chalk from "chalk";
import {
  DEFAULT_MAX_RETRIES,
  isApproachingLimit,
  millisecondsUntilReset,
  parseRateLimitHeaders,
  retryOn429,
  sleep,
  type RateLimitInfo,
} from "./retry.js";

// PUT is only used by Guardian/MFA's full-replace write endpoints so far (see mfa-*/update-*.ts) -
// every other entity's write call is a PATCH.
export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface RequestDescriptor {
  method: HttpMethod;
  path: string;
  // `object` rather than `Record<string, unknown>` - the SDK's per-endpoint params interfaces
  // (e.g. Management.GetClientRequestParameters) have no string index signature, so they aren't
  // structurally assignable to Record<string, unknown> even though every property is.
  query?: object;
  body?: unknown;
}

export interface ManagementApiClient {
  request<T>(descriptor: RequestDescriptor): Promise<T>;
}

export interface ManagementApiClientOptions {
  domain: string;
  token: string;
  // The calling token's own granted scopes, if known - unused by this bare client itself (it's
  // the composition root in index.ts that actually forwards this into each entity namespace as
  // their default `scopes`), but carried here since this is the one options object a caller
  // already builds to get a client at all.
  scopes?: string[];
  // How many times a 429 is retried before giving up - see retry.ts. Rarely worth overriding;
  // exposed mainly so a test (or a script issuing an unusually large burst of calls) can tune it.
  maxRetries?: number;
}

// Carries the HTTP status so a caller can react to a specific one (a 404 meaning "this local
// record no longer exists on the tenant," say) without parsing it back out of a message string.
// `data` is the full parsed error body (e.g. `errorCode`, validation `fields`) - kept alongside
// `message` rather than folded into it, so a CLI-level error printer can show the two separately.
// `rateLimit` carries the failing response's own rate-limit headers, when present, so
// retryOn429 (retry.ts) can wait exactly until the bucket resets instead of guessing a backoff.
export class ManagementApiError extends Error {
  constructor(
    public readonly status: number,
    path: string,
    apiMessage: string,
    public readonly data?: Record<string, unknown>,
    public readonly rateLimit?: RateLimitInfo
  ) {
    super(`Failed to ${path}: (${status}) ${apiMessage}`);
    this.name = "ManagementApiError";
  }
}

function buildUrl(domain: string, path: string, query?: object): string {
  const url = new URL(`https://${domain}/api/v2${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function parseResponse<T>(
  response: Response,
  path: string,
  rateLimit: RateLimitInfo | undefined
): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const result = (await response.json()) as T & { message?: string };
  if (!response.ok) {
    throw new ManagementApiError(
      response.status,
      path,
      result.message ?? "",
      result as unknown as Record<string, unknown>,
      rateLimit
    );
  }
  return result;
}

export function createManagementApiClient(
  options: ManagementApiClientOptions
): ManagementApiClient {
  const { domain, token, maxRetries = DEFAULT_MAX_RETRIES } = options;

  // The most recent rate-limit bucket state known from any response, 429s included - a 429 is
  // often the *only* signal this process ever gets that the bucket is empty (e.g. a whole
  // concurrent batch that got rate-limited together before any of them saw a healthy response),
  // so excluding it here would mean every later batch keeps firing blind into more 429s instead of
  // learning from the one that already happened.
  let lastKnownRateLimit: RateLimitInfo | undefined;
  // Set whenever reserveBucketSlot decides to pause; every call (not just the one that decided to
  // pause) checks it first, so concurrent callers already past the decision point still wait out
  // the same pause instead of racing ahead.
  let pausedUntilMs = 0;

  // Called once per logical request() call, *not* from inside retryOn429's retry loop - a retry
  // already got its own precise reset-based wait from retryOn429 itself (using the 429's own
  // headers), so re-running this on each retry would just re-evaluate the exact same data
  // immediately after that wait, always landing on the "reset time already passed" branch below
  // and silently clearing the one signal a concurrent sibling needed to see, before it ever got a
  // chance to. Keeping this outside the retry loop means a 429 still informs every *other*,
  // genuinely new dispatch (the real point of tracking it at all), without the owning request's
  // own retry immediately erasing that signal first.
  //
  // Runs synchronously up to its first `await`, which is what makes it safe for concurrent
  // dispatch (see mapWithConcurrency, concurrency.ts): several requests started at once each call
  // this in strict order before any of them reaches the network, so the decrement below is never
  // raced - each sees the previous call's already-decremented estimate, not the same stale value.
  async function reserveBucketSlot(method: HttpMethod, path: string): Promise<void> {
    const pauseMs = pausedUntilMs - Date.now();
    if (pauseMs > 0) await sleep(pauseMs);

    if (!lastKnownRateLimit) return; // nothing known yet - nothing to gate on

    const estimatedRemaining = lastKnownRateLimit.remaining;
    lastKnownRateLimit = {
      ...lastKnownRateLimit,
      remaining: Math.max(0, estimatedRemaining - 1),
    };
    if (!isApproachingLimit({ ...lastKnownRateLimit, remaining: estimatedRemaining }))
      return;

    const delayMs = millisecondsUntilReset(lastKnownRateLimit);
    if (delayMs <= 0) {
      // The bucket's own reset time has already passed - most likely this is the request right
      // after retryOn429 waited out a 429 using this same data (see the comment on
      // lastKnownRateLimit above). Nothing left to actually wait for; just assume it's refilled.
      lastKnownRateLimit = { ...lastKnownRateLimit, remaining: lastKnownRateLimit.limit };
      return;
    }

    pausedUntilMs = Date.now() + delayMs;
    console.log(
      chalk.yellow(
        `Approaching Auth0 rate limit before ${method} ${path} ` +
          `(~${estimatedRemaining}/${lastKnownRateLimit.limit} requests left) - ` +
          `pausing for ${delayMs}ms until the bucket resets`
      )
    );
    await sleep(delayMs);
    lastKnownRateLimit = { ...lastKnownRateLimit, remaining: lastKnownRateLimit.limit };
  }

  return {
    async request<T>({ method, path, query, body }: RequestDescriptor): Promise<T> {
      await reserveBucketSlot(method, path);

      return retryOn429(
        async () => {
          const response = await fetch(buildUrl(domain, path, query), {
            method,
            headers: {
              Authorization: `Bearer ${token}`,
              ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
            },
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          });

          const rateLimit = parseRateLimitHeaders(response.headers);
          if (rateLimit) lastKnownRateLimit = rateLimit;

          return parseResponse<T>(response, path, rateLimit);
        },
        {
          maxRetries,
          onRetry: (attempt, delayMs, rateLimit) =>
            console.log(
              chalk.yellow(
                rateLimit
                  ? `Rate limited (429) on ${method} ${path} - waiting ${delayMs}ms for the ` +
                      `bucket to reset (attempt ${attempt}/${maxRetries})`
                  : `Rate limited (429) on ${method} ${path} - retrying in ${delayMs}ms ` +
                      `(attempt ${attempt}/${maxRetries})`
              )
            ),
        }
      );
    },
  };
}
