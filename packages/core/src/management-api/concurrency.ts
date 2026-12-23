// A dependency-free stand-in for a library like p-limit. Runs `fn` over every item in `items`, at
// most `limit` at a time, preserving each result's position regardless of which finishes first.
//
// Every individual Management API request already retries on its own 429 and proactively backs
// off once a response shows the bucket is low (see retry.ts and api-client.ts's
// reserveBucketSlot) - but that doesn't prevent an unbounded `Promise.all` from firing dozens of
// requests at once in the first place - and firing them all at once is worse than it sounds: every
// one that gets rate-limited backs off and retries on roughly the same schedule, so an unbounded
// burst tends to retry in near-lockstep rather than spreading out, and can still exhaust every
// request's own retry budget together. Confirmed against a real tenant (2026-12-17) -
// prompts-partials' own listPromptPartialsRecords fired all 10 prompt screens' GETs at once and
// failed outright under sustained rate limiting; connectionsEntity.ts's listConnectionsByStrategy
// was the first place in this project to fan out one (or more) request per record rather than a
// fixed, small number of sub-resource calls, so nothing existing already capped this before that.
//
// This bounds concurrency, but doesn't by itself prevent a burst of `limit` requests from
// exceeding a *specific* endpoint's own tight rate-limit policy - a batch's first wave fires with
// nothing yet known about the bucket, since none of `limit` workers calling fn() in the same
// synchronous burst has a response back yet. Two different fixes for that were tried here and
// reverted, in favor of just taking the fast path and letting retry.ts's reactive, header-driven
// 429 recovery handle the rare case where this endpoint's own bucket actually is low: always
// running the first item alone (so later items have a real response to react to) added a full
// extra round trip to every entity's pull, not just the one that needed it; a proactive
// client-side pacer built for prompts-partials' own documented policy (burst 5, sustained
// 5/minute) guaranteed no 429 but always cost the full worst-case wait, even when the bucket
// wasn't actually low (the common case, since nothing had hit that endpoint recently). See
// promptPartialsEntity.ts's own comment on `listPromptPartialsRecords` for that history.
export const DEFAULT_CONCURRENCY_LIMIT = 5; // matches auth0-deploy-cli's own CONCURRENT_CALLS

export async function mapWithConcurrency<TItem, TResult>(
  items: readonly TItem[],
  limit: number,
  fn: (item: TItem, index: number) => Promise<TResult>
): Promise<TResult[]> {
  const results: TResult[] = new Array(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));

  return results;
}
