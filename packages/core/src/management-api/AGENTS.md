# Management API - Agent Instructions

Audience: an agent with no prior context on this codebase, picking up the next entity (e.g.
`connections`, `actions`). This describes how the layer works today and the conventions to follow
writing a new one. For the history of _why_ it's shaped this way - rejected approaches, what was
deliberately deferred - read `projects/001 Replace Deploy CLI.md` first; it's a thread-handoff doc,
not fully current (notably: it says "no tests" - that's stale, tests are expected now, see below),
but the architecture and boundary decisions in it still hold. Re-read the actual code before
trusting anything here; it drifts.

## What this replaces

This whole directory is a from-scratch, entity-by-entity replacement for `auth0-deploy-cli`
(`auth0-deploy-cli: file:../auth0-deploy-cli`, a separate repo). Nothing here imports it or reuses
its code. The `auth0` npm package is used **only for its TypeScript types** (the `Management`
namespace) - nothing instantiates or calls through its `ManagementClient`. When porting a quirk
from `auth0-deploy-cli`, verify it against that repo's actual current source rather than
remembering/guessing it - several ported assumptions this session turned out to be subtly wrong
on first pass (see "Read-path field handling" below for a real example).

## The three layers

```
api-client.ts          the only file that does I/O - knows nothing about any entity
<entity>/*.ts           one pure request builder per endpoint + the entity's own field rules
<entity>/index.ts       rolls the directory up into a namespace
index.ts                composition root - the only file that knows about every entity
```

1. **`api-client.ts`** - `createManagementApiClient({ domain, token })` returns
   `{ request<T>(descriptor) }`. Holds `domain`/`token` so nothing above it passes them per call.
   Deliberately minimal: base URL + auth header + query serialization + JSON parse/error handling,
   plus 429 retry-with-backoff (`retry.ts` - see "Rate limit handling" below). Never add
   entity-specific logic here.

2. **An entity directory** (e.g. `clients/`) - one file per Management API endpoint, named after
   the operation: `get-client.ts`, `list-clients.ts`, `create-client.ts`, `update-client.ts`,
   `delete-client.ts`. Each exports a **pure, synchronous request builder**: takes typed
   params/body, returns a `RequestDescriptor` (`{ method, path, query?, body? }`, defined in
   `../api-client.ts`). No I/O, no `domain`/`token`, never calls `fetch` or a client directly.
   Reuse types from the `auth0` package's `Management` namespace for params/bodies/responses
   rather than hand-authoring them, unless the SDK's generated type is demonstrably wrong.

3. **`<entity>/index.ts`** rolls the directory up:
   - Re-exports every builder function and its types.
   - Exports the canonical entity type (e.g. `Client = Management.Client`).
   - Exports `identifierField` (the field that addresses one record, e.g. `"client_id"`) and
     `isSingleton` (`false` for a normal collection resource like clients; `true` for a tenant-wide
     singleton with no id and no list/create/delete). Confirmed with the user 2026-12-06 for the
     first real singleton, `settings` (tenant settings) - `packages/tenant-config`'s
     `EntityDefinition` mirrors this same flag (see its own doc comments), and every generic
     command (pull/push/clone/watch) branches on it; `delete` refuses a singleton outright (see
     `commands/delete.ts` - there's nothing to orphan-scan without a `list()`, and a singleton
     always exists remotely regardless of local state).
   - Exports `create<Entity>Namespace(client: ManagementApiClient)`, wiring each builder to
     `client.request(...)` and returning the entity's callable methods (e.g.
     `{ get, list, create, update, delete }`).
   - `list` always fetches every record across all pages via `paginateAll` (`../pagination.ts`) -
     a generic, entity-agnostic page-walker reused by any entity's `list`. Its exposed params type
     omits `page`/`include_totals`, since pagination is the helper's job, not a meaningful caller
     input for "give me everything." The single-page builder (`list-<entities>.ts`) is untouched
     and still accepts the full param set, for anything that wants one page directly.
   - `get`/`list` run every record through the entity's own export-field handling before
     returning (see "Read-path field handling" below) - every caller gets something safe to write
     to disk without needing to know to do that itself.
   - A `list` may default a filter param that excludes records that don't belong in a demo/local
     config context (e.g. `clients.list()` defaults `is_global: false`, excluding the tenant's own
     implicit client) - overridable by an explicit value in the caller's own params.

4. **`index.ts`** (this directory's top level) is the composition root - the only file that needs
   to know about every entity. `createManagementApiClient(options)` composes the core client
   (`api-client.ts`) with each entity's namespace: `{ ...core, clients: createClientsNamespace(core) }`.
   **Adding a new entity means writing its directory and adding one line here - `api-client.ts`
   never changes.**

## Where entity-specific logic is, and isn't, allowed

Easy to get wrong - re-read this before writing a builder:

- **Allowed in a builder**: refuse to build a request (throw) to block a parameter that should
  never be sent through that path (e.g. `create-client.ts` rejects `client_secret` - rotate
  through the dedicated endpoint instead); strip or restrict fields that are purely mechanical -
  required for the call to succeed regardless of what local config says, and **not fixable by
  editing local config** (a CIMD client's editable-field restriction; `token_vault_privileged_access`,
  whose credentials are tenant-specific ids that can never round-trip).
- **Not allowed in a builder or namespace method**: anything spanning multiple entities or records
  (diffing, exclusion lists, name-to-id resolution via another entity), or coordinating across
  separate handlers. That belongs "one layer up," in code that doesn't exist yet (referred to in
  `001` as "the deploy scripts" - the future `push`/`watch` logic in `packages/tenant-config`).
- **Not allowed here at all**: a problem that's actually _fixable by editing local config_ (a
  deprecated field name a human could rename, a field set outside what's valid for the record's
  shape). That belongs in `packages/tenant-config/src/validate/entity-handlers/<entity>/` instead - one file per check
  (not per field), prefixed with the entity name (`clientsDeprecatedFieldNames.ts`,
  `clientsCimdFieldsNotEditable.ts`), rolled up by an `index.ts`, run against local config _before_
  a push ever reaches this layer. `validate` and `management-api` are meant to stay independent -
  they deliberately don't import each other, so if a rule needs to live in both places (e.g. a
  CIMD-editable-field allowlist also enforced here for real), keep the two copies in sync by hand
  and say so in a comment on both sides.

## Write-path field handling

The generic mechanic is `stripFields` (`../stripFields.ts`) - entity-agnostic, reusable by any
entity's create/update. Takes a body, a flat list of field names, a context label for logging, and
an options bag (`{ reason?, quiet? }`). Logs each field it removes, in gray, **unless**
`quiet: true` - a write-path strip should stay visible ("a push is never silently rewriting a
payload" was an explicit, deliberate request; don't quiet these without being asked). Each entity's
`create-<entity>.ts`/`update-<entity>.ts` has its own `STRIPPED_CREATE_FIELDS`/
`STRIPPED_UPDATE_FIELDS` list of fields the API itself rejects or silently ignores on write
(`created_at`, `updated_at`, `jwks_uri`, read-only ids, immutable-after-creation fields, ...).

A guardrail that isn't a flat field strip (nested-field logic, a conditional restriction) lives in
`<entity>/sanitize.ts`, shared between create and update (e.g. `clients/sanitize.ts`:
`stripSecretEncoded` for `jwt_configuration.secret_encoded`, `stripTokenVaultPrivilegedAccess`).

## Read-path field handling

This is newer than `001` and the thing most likely to bite a careless port: **what belongs in a
local config file is a different list from what the API rejects on write** - don't assume they're
the same list, and don't assume porting `auth0-deploy-cli`'s export-side field handling by name
alone is correct without checking its actual current source.

- `<entity>/exportFields.ts` exports `<ENTITY>_EXPORT_EXCLUDED_FIELDS`: fields a get/list response
  has that should **never** reach a local file - live secrets (`client_secret`, `signing_keys` -
  real certs, not placeholders) and genuinely read-only/deprecated fields the API never accepts
  back on write (`global`, `tenant`, `owners`, ...). Applied via `stripFields(..., { quiet: true })`
  inside the entity's `index.ts` (e.g. `stripExportFields`) - quiet, because logging a secret-strip
  on every single pull is just noise, unlike a write-path strip a human might need to notice.
- **`created_at`/`updated_at` are deliberately _not_ on this list.** They're worth keeping in local
  config for reference even though they're useless to send back - and they already aren't: the
  write-path `STRIPPED_CREATE_FIELDS`/`STRIPPED_UPDATE_FIELDS` lists strip them independently, so
  nothing else needs to change to keep them out of what gets sent. A field belongs on the
  write-path list, the read-path list, or both, for different reasons - reason about each
  direction separately rather than assuming one shared "read-only fields" list covers both.
- **A deprecated field that's still the only place a setting lives for some records needs to be
  _promoted_, not just dropped.** Auth0 sometimes still returns a deprecated field for backward
  compatibility (e.g. `cross_origin_auth`, superseded by `cross_origin_authentication`) - a record
  old enough to only have the deprecated field would silently lose the setting if a read-path strip
  just deleted it. The fix: a small `promote<Thing>` function (e.g.
  `promoteDeprecatedCrossOriginAuth`) that carries the deprecated field's value onto the current
  field name first, _if that field isn't already present_, then the exclusion list drops the
  deprecated name as normal. This was an actual bug caught after it shipped, not a hypothetical -
  check whether an entity's deprecated fields need this before assuming a flat exclusion list is
  enough.
- **Never let a get/list return a live secret un-stripped into something that could get written to
  disk.** This happened for real this session (a `client_secret` briefly landed in a tracked file
  during testing, caught and reverted before being committed) - when writing a new entity's
  `exportFields.ts`, actually check what the raw API response contains (a live call against a real
  tenant, not just reading docs) before trusting your own field list is complete.

## Pagination

`../pagination.ts`'s `paginateAll(fetchPage, options?)` is generic and entity-agnostic - a new
entity's `list` should use it the same way `clients/index.ts` does, not reimplement paging. It
loops until a page comes back shorter than the requested size (including empty), deliberately
avoiding `include_totals`/`total`-based termination since the items-array field name differs per
entity's paginated envelope (`clients`, `users`, ...). Default page size 100, overridable via
`options.perPage`.

## Scope checks

Every builder calls `requireScopes` (`../requireScopes.ts`) with the scope(s) its own operation
needs, before building the request - see that file, `clients/get-client.ts`, and `clients/index.ts`
(the `async` wrapping on `create`/`update`/`delete` matters, not just stylistic - read the comment
there) for the mechanism and reasoning.

## Testing

Tests are expected now - `001`'s "no tests right now" note is stale (left from an earlier,
unstable iteration of this shape; the user never re-raised holding off once the shape settled, and
plenty of tests were added this session without objection). Co-locate `<file>.test.ts` next to
what it tests. For a namespace's `get`/`list` (field-stripping behavior, filter defaults), build a
fake `ManagementApiClient` with a mocked `request` (`vi.fn().mockResolvedValue(...)`) - no real
`fetch`, no real network. Pure request builders need no mocking at all - they return a plain
object. See `clients/index.test.ts`, `exportFields.test.ts`, `stripFields.test.ts` for the current
pattern.

## Making a new entity pullable

Writing the `management-api/<entity>/` module is necessary but not sufficient for
`demo pull`/`--entity`/`--local`/`--all` to know about it - that's a separate, small registration
step in a different package: `packages/tenant-config/src/entityRegistry.ts`. Add one entry mapping
the entity's name to its `list`/`get` functions, `identifierField`, and a `fileName(record)`
function (what a pulled record's local filename is based on, e.g. a client's `.name`). `pull --all`
is exactly "every entry in this registry" - nothing else to wire up for a new entity to become
pullable once its `management-api` module exists.

## Keeping the OpenAPI reference in sync

Before building or touching an entity, re-run `npm run openapi:update` and read the matching
`tools/openapi/reference/<group>.md` (see `agents/skills/update-auth0-openapi-schema.md`) rather
than trusting a path/scope/enum from memory or a prior session - Auth0's schema moves, and this
reference is exactly what catches it. If the entity hardcodes a fixed value list mirroring one of
Auth0's own enums (a prompt/screen/factor name, say), that file's generated "Enums" section is the
source of truth for it - cross-check the hardcoded list against it, and add a test that reads the
committed reference file directly (never the gitignored `.cache/`) so future drift fails a normal
test run instead of depending on someone remembering to diff by hand. See
`packages/tenant-config/src/promptsTextEntity.ts`'s `PROMPT_NAMES` and its test for the pattern,
and `agents/plans/013 Add prompts custom text.md` for why this was added (a stale hardcoded list
shipped before this check existed). This is also enforced as a path-scoped rule - see
`.claude/rules/openapi-entity-sync.md`.

## Rate limit handling (built 2026-12-06, made header-driven and concurrency-aware 2026-12-22)

`retry.ts` is written to be read on its own as a reference for how to handle Auth0 Management API
rate limiting - following Auth0's own published guidance
(https://auth0.com/docs/troubleshoot/customer-support/operational-policies/rate-limit-policy/rate-limit-use-cases)
rather than a blind retry curve. Every response carries `X-RateLimit-Limit`/`-Remaining`/`-Reset`
headers; `api-client.ts`'s `request()` uses them two ways:

- **Proactively**: `reserveBucketSlot()` (closure state inside `createManagementApiClient`, called
  once per logical `request()` call - _not_ from inside `retryOn429`'s retry loop, see below) runs
  _before_ dispatch, using `lastKnownRateLimit` from the most recent response, **429s included** -
  a 429 is often the only signal this process ever gets that a bucket is empty (a whole concurrent
  batch rate-limited together before any of them saw a healthy response), so excluding it would
  mean every later request keeps firing blind into more 429s instead of learning from the one that
  already happened. Once estimated remaining drops to `SLOW_DOWN_REMAINING_RATIO` (20%) of limit -
  the same 80%-consumed threshold at which Auth0's own systems log an `api_limit_warning` - it
  pauses until the bucket resets before letting the request go out, logging why, instead of
  letting it go out and 429 anyway. `reserveBucketSlot` runs synchronously up to its first `await`,
  so a burst of concurrent calls (mapWithConcurrency, `concurrency.ts`) each reserve a slot off the
  previous call's already-decremented estimate rather than all reading the same stale `remaining`
  value - see `index.test.ts`'s "gates a concurrent burst" and "learns the bucket is empty from a
  429" tests. Called once per logical request rather than on every retry attempt, since a retry
  already gets its own precise reset-based wait from `retryOn429` using the 429's own headers -
  re-running the proactive check there would just re-evaluate the same data immediately after that
  wait, always landing on "reset time already passed" for no benefit.
- **Reactively**: `retryOn429` (still the retry loop, up to `maxRetries` - default 3, overridable
  via `ManagementApiClientOptions`) waits exactly until `X-RateLimit-Reset` when the 429 carries
  rate-limit headers (attached to `ManagementApiError.rateLimit`), instead of guessing. This is the
  backstop for whatever the proactive estimate above didn't catch - notably the very first requests
  of a run, before anything is known about the bucket at all. The original blind
  exponential-backoff-with-jitter curve (ported from the `auth0` npm package's own `retry()`,
  `node_modules/auth0/dist/cjs/lib/retry.js`) still exists as `calculateFallbackBackoffDelay`, used
  only if a 429 somehow arrives without parsable headers - Auth0 always sends them per its own
  docs, so this is a defensive last resort, not the primary strategy anymore.

**Neither of the above can protect a batch's very first wave of concurrent dispatch** - if `limit`
workers all call `fn()` in the same synchronous burst (`mapWithConcurrency`, `concurrency.ts`),
none of them has a response back yet, so there's nothing for `reserveBucketSlot` to judge against.
Confirmed against a real tenant (2026-12-17, revisited 2026-12-22) that prompts-partials' own
`listPromptPartialsRecords` kept 429ing as a group despite every fix above - and confirmed, the
same day, that compensating for this generically isn't worth it. Two different fixes were tried
here and reverted:

- Always running `mapWithConcurrency`'s first item alone, awaited, before starting any other
  worker - every item after the first then had at least one real response to judge against. Worked,
  but cost one extra sequential round trip on _every_ entity's `mapWithConcurrency` call, not just
  the one that actually needed it.
- A proactive client-side pacer (`tokenBucketLimiter.ts`, since removed) built specifically for
  `/prompts/{prompt}/partials`'s own documented policy (confirmed against Auth0's own docs,
  2026-12-22: "burst limit 5, sustained limit 5/minute") - a `TokenBucketLimiter` modeled on a true
  token bucket (to match Auth0's `X-RateLimit-Reset` wording - "additional requests" arriving
  incrementally, not the whole bucket resetting at once) that made every `pull` of this entity pace
  itself to the documented worst case. This genuinely eliminated 429s for this endpoint, but always
  paid the full ~60s worst-case wait - even on the common case where nothing had hit this endpoint
  recently and all 10 requests would have sailed through in under a second. Explicitly rejected in
  favor of speed: take the fast path, and let `retryOn429`'s reactive, header-driven recovery (which
  waits the _correct_, response-driven amount, not the documented worst case) handle the rare run
  where this endpoint's bucket actually is low. See `promptPartialsEntity.ts`'s own comment on
  `listPromptPartialsRecords` for this history, in case it's ever reconsidered.

No bigger adaptive-concurrency or per-endpoint-group bucket tracking has been added beyond what's
described above (Auth0 may rate-limit different endpoint groups separately, which a single
`lastKnownRateLimit` per client doesn't account for) - `SLOW_DOWN_REMAINING_FLOOR` (an absolute
floor alongside `isApproachingLimit`'s ratio, added because 20% of a small limit like 2 rounds to 0
and would never fire) is the one piece of that investigation that's still active, independent of
the prompts-partials-specific work above.

Lives inside `request()` itself (not a separate composable wrapper like `paginateAll`) - unlike
pagination, a 429 can hit any call (get/list/create/update/delete alike), so baking it into the one
shared executor means every existing and future call site gets it for free, with nothing to
additionally wire in.

- **Token caching** - this repo has a working reference elsewhere (`clientCredentials.ts`'s
  `getClientCredentialsToken` takes an optional `cache`; `src/scripts/utils/fileCache.ts` is the
  existing file-backed cache used by the old `export.ts`). Whether a new entity's call sites should
  wire this in, and how, hasn't been decided.
- **Wiring `validate` into push** - validation still only runs standalone (`demo validate`);
  nothing in a push/deploy path calls it yet. Don't assume "run before push" means
  "block on any finding" vs. "warn and continue" vs. "block only on critical" - confirm before
  wiring it in, if that's ever the task.
- ~~`packages/core/src/management-api/actions-modules/README.md` has a standalone, unacted-on
  note: action module version numbers need to be pulled down after deployment and reconciled with
  the local module file - parked, not designed.~~ Built 2026-12-06 - see that README's "Version
  reconciliation" section and `packages/tenant-config/src/reconcileModuleVersion.ts`.
- ~~`actions/README.md`'s "Not yet built" named triggers (`/actions/triggers/:id/bindings`) as a
  gap - parked, not designed.~~ Built 2026-12-08, bindings only (not trigger metadata) - see
  `triggers/README.md` and `packages/tenant-config/src/reconcileTriggerBindings.ts`. Deliberately
  add-only: an action's `all_changes_deployed` only describes build/deploy status, not binding
  intent (the live `Action` type has no "is this bound" field at all), so this never removes a
  binding on its own - confirmed with the user rather than porting the legacy
  `src/deploy/buildTriggers.ts`'s own add-and-remove behavior as-is.
