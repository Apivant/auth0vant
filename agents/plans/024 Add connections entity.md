# 024 Add connections entity

## Original Prompt

I want to add connections to the tenant-config package. The connections endpoints are documentated here:

tools/openapi/reference/connections.md

The tenant config package is here:

packages/tenant-config

We're replacing functionality in the Deploy CLI. There could be helpful logic there around validation, transformation, etc.:

/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers

Please ask if there are any non-standard deployment patterns in the deploy CLI before moving forward. Note that the deploy CLI treats database connections different than the other connections so that's something to think about, whether we should do that here or not.

Make sure to address all commands provide by this package (but ask if there are parts that seem unclear or don't apply):

- `validate`
- `clone`
- `generate`
- `delete`

## Original context

Requested 2026-12-17. API reference: `tools/openapi/reference/connections.md` (32 operations).
Deploy CLI reference: `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/
connections.ts` and `databases.ts`.

Audience: an agent resuming this with no prior conversation history. This is a review pass,
before any code is written - re-read the actual code/SDK types before trusting anything below.

## Key findings

- **A `database-connections` validate entity already exists, unwired.**
  `packages/tenant-config/src/validate/entity-handlers/databases/` has a full checkmate-backed
  rule set (12 checks) and `runValidate.ts` already has a `"database-connections"` branch in
  `SUPPORTED_ENTITIES`/`getEntityFiles`/`loadAndValidate` - but there's no `entityRegistry.ts`
  entry, so nothing can ever populate real files for it to validate. It reads
  `tenants/<tenant>/database-connections/<name>/database.json` plus sibling script files
  resolved from `options.customScripts`' relative `"./script.js"` paths. This is a direct port of
  deploy-cli's own `databases.ts` directory convention (one subfolder per database connection,
  `database.json` + one `.js` file per custom script) - the entity name/shape below was chosen to
  match what `validate` already expects, same precedent as project 023's attack-protection.
- **`enabled_clients` needs no second API call.** The OpenAPI reference lists a separate
  `GET`/`PATCH /connections/{id}/clients` pair, which looked like it might require
  publish-after-write-style plumbing (two requests per push, like custom-domains' `setDefault`).
  Checked directly against the installed SDK's own types
  (`node_modules/auth0/dist/cjs/management/api/types/types.d.ts`): `enabled_clients: string[]` is
  already part of `ConnectionCommon`/`CreateConnectionCommon`, which every
  `CreateConnectionRequestContent*`/`UpdateConnectionRequestContent*` variant extends - it's a
  plain field on the regular create/update body and on `GetConnectionResponseContent`, same as any
  other field. The separate `/clients` sub-endpoint is additional surface, not the only way to set
  it - out of scope per the decision below, so this needs no bespoke handling at all.
- **Custom scripts: deploy-cli's list is narrower than what the API now accepts.**
  `auth0-deploy-cli`'s `constants.DATABASE_SCRIPTS` has 7 entries (`get_user`, `create`, `verify`,
  `login`, `change_password`, `delete`, `change_email`). The SDK's own
  `ConnectionCustomScripts` type has 9: those 7 plus `change_username` and `change_phone_number`.
  Building against the full 9-field SDK type, not deploy-cli's older list.
- **`connections.list()` supports a `strategy` filter** (`ListConnectionsQueryParameters.strategy:
  string[]`), so both entities can call the same underlying list and split by strategy
  (`"auth0"` → database-connections, everything else → connections) without two different API
  shapes.
- **SDK submodule structure mirrors the OpenAPI groupings exactly**: `api.connections.{list, get,
  create, update, delete, checkStatus}`, `.clients.{get, update}`, `.keys.{create, get, rotate}`,
  `.directoryProvisioning.*`, `.scimConfiguration.*`, `.users.deleteByEmail`.

## Decisions confirmed with the user (2026-12-17)

1. **Two separate entities**: `connections` and `database-connections` (not one entity branching
   internally by strategy) - matches the existing validate handler's directory convention and
   deploy-cli's own `connections.ts`/`databases.ts` split.
2. **Custom scripts**: reuse the existing `nestedCodeFields` mechanism (already writes one sidecar
   file per leaf string under `<entity>/<baseFileName>/`) rather than building something new.
   Building against the full 9-field `ConnectionCustomScripts` set (see above), not deploy-cli's
   narrower 7.
3. **API surface**: core CRUD (`list`/`get`/`create`/`update`/`delete`) plus `enabled_clients`
   only. Keys, directory-provisioning, SCIM configuration, and status-check are all out of scope
   for this pass - no deploy-cli precedent for any of them, same reasoning as custom-domains'
   `test`/`verify` being left out in project 011.
4. **`enabled_clients`**: stored locally as raw `client_id` values, not translated to/from client
   name the way deploy-cli does it. Simpler, no cross-entity lookup dependency.
5. **Secrets on GET**: assumed not echoed back by the API for the strategies in scope (same as
   resource-servers' `signing_secret`) - **to be verified against a real pull before deciding
   whether an `exportFields.ts` is needed**, not taken on faith.
6. **Validate**: no new rules for non-database connections in this pass. "Address validate" here
   means getting real data flowing into the existing `database-connections` handler by adding the
   `entityRegistry.ts` entry - the validate logic itself is already built and wired.
7. **Generate**: should work for both entities, but no built-in blank-scaffold fallback (unlike
   `BLANK_CAPABLE_TYPES`) - relies on the external templates repo only, same posture as most
   non-trivial entity types today.

## Proposed chunks

1. `packages/core/src/management-api/connections/` module (list/get/create/update/delete, one
   file per operation per the `resource-servers` convention) + README. Confirm the secrets-on-GET
   assumption (#5) against a real pull before finalizing whether `exportFields.ts` is needed.
   `entityRegistry.ts` entry for `connections` (list filtered to exclude `strategy: "auth0"`).
2. `entityRegistry.ts` entry for `database-connections` (list filtered to `strategy: ["auth0"]`),
   `nestedCodeFields` wired for the 9 `customScripts` fields, directory/file-naming matching what
   `validate` already expects.
3. `generate/entity-handlers/connections.ts` and `.../databaseConnections.ts` (template-based
   only, no blank scaffold per decision #7).
4. Confirm `validate` works end to end now that `database-connections` has real data (no new code
   expected here - just verification).
5. Docs (`README.md`, `docs/commands/*.md`) + full build/test/lint/format pass.

## Chunk 1: built

- **`packages/core/src/management-api/connections/`** - new module: `list-connections.ts`,
  `get-connection.ts`, `create-connection.ts`, `update-connection.ts`, `delete-connection.ts`,
  `index.ts` (+ tests), `README.md`. Checkpoint-paginated `list()` (same `paginateAllCheckpoint`/
  `{ next?, connections? }` envelope shape as `client-grants`). `create`/`update` strip only
  `id` (create) and `id`/`name`/`strategy` (update, both immutable after creation) - confirmed by
  diffing `CreateConnectionRequestContent`/`UpdateConnectionRequestContent` against
  `GetConnectionResponseContent` directly, not assumed. `enabled_clients` is kept as the plain,
  API-deprecated field (not the dedicated `/connections/{id}/clients` endpoint) - see the README's
  own section for why this needs no second API call, matching `auth0-deploy-cli`'s own behavior.
  Wired into the composition root (`management-api/index.ts`) as `api.connections`.
- **New finding, flagged in the module's README, not yet resolved**: `ConnectionForList` (what
  `list()` actually returns) has no `enabled_clients` field at all, unlike a single `get()`'s
  response - `pull --all`/`pull --entity` write `list()`'s records directly (confirmed by reading
  `pullEntity.ts`; only `--file` re-fetches via `get()`), so a bulk pull may not actually capture
  `enabled_clients` until this is checked against a real tenant. Not blocking this chunk, but
  needs resolving before `enabled_clients` can be considered reliably supported.
- **`entityRegistry.ts`** gained a `"connections"` entry (displayName "Connections") - full CRUD,
  `list()` filters out `strategy: "auth0"` client-side (server-side `strategy` filtering only
  supports an include-list, not exclude, so `database-connections` in chunk 2 will filter
  server-side instead while this one filters after the fact). `identifierField: "id"`,
  `fileName` uses the record's own `name` unsanitized (API already restricts it to
  alphanumerics/`-`, same as `clients`).
- **`requiredManagementScopes.ts`** gained a matching `"connections"` scope family
  (`read`/`create`/`update`/`delete:connections`).
- Build/test/lint all pass (1570 tests, 207 files). `npm run format` picked up unrelated
  pre-existing drift across `tools/openapi/reference/*`, `README.md`, and several files in
  `packages/app`/`packages/tenant-config` (same thing project 023 ran into) - reverted, out of
  scope for this change.

## `enabled_clients` gap closed (2026-12-17)

Confirmed with the user: the `list()`-is-missing-`enabled_clients` gap flagged above matters
enough to always pay for, not just a nice-to-have. `entityRegistry.ts` gained
`listConnectionsByStrategy` - shared by both `"connections"` and `"database-connections"` - which
calls `api.connections.list()` to enumerate matching ids (filtered by strategy), then re-fetches
each one individually via `api.connections.get()` before returning it, rather than trusting
`list()`'s own (possibly trimmed) shape. One extra request per connection on a bulk pull, accepted
deliberately. `entityRegistry.test.ts`'s own `"connections"` list test updated to assert the
re-fetch happens.

## Chunk 2: built - `database-connections` entity

- **New finding, course-correcting the "reuse `nestedCodeFields`" decision from the plan above**:
  reading `localEntityFiles.ts` closely before wiring anything up showed `nestedCodeFields`
  recurses over the *entire* record looking for string leaves (right for `prompts-partials`, where
  every field but `id` really is nested inline source) - applied to a database connection
  (`name`, `strategy`, every other `options.*` setting are all ordinary config, only
  `options.customScripts`' own entries are code) it would have sidecared `name`/`strategy`/every
  string option into its own tiny file. It also infers sidecar paths purely from directory
  structure, never storing a path breadcrumb - but the pre-existing (unreachable until now)
  `validate/entity-handlers/databases/index.ts` branch, matching `auth0-deploy-cli`'s own
  `databases.ts`, already expects an explicit `"./script.js"` breadcrumb stored in
  `options.customScripts` itself. Neither existing primitive fit, so a new one was added instead of
  forcing the reuse:
  - **`entityRegistry.ts`** gained `EntityDefinition.codeMapPath?: readonly string[]` - names a
    dotted path (`["options", "customScripts"]`) to a sub-object whose own string-valued entries
    are each a real inline script; everything else in the record stays plain JSON.
  - **`localEntityFiles.ts`** gained `writeCodeMapFields`/`readCodeMapFields` (+ `getAtPath`/
    `withAtPath` helpers), wired into `writeEntityRecord`/`readEntityRecord` alongside the
    existing `codeField`/`nestedCodeFields` branches, and `hasCodeSidecars()` now also checks
    `codeMapPath`. Each script writes to its own sidecar (`<entity>/<baseFileName>/<key><ext>`),
    replaced in the JSON by a path relative to the record's own folder (`"./login.js"`) - matching
    `auth0-deploy-cli`'s `databases.ts` exactly, not the `tenantDir`-relative convention
    `codeField`/`nestedCodeFields` use elsewhere. Covered by new tests in both
    `localEntityFiles.test.ts` (write/read round-trip, stale-path handling, non-path values left
    alone) and `entityRegistry.test.ts`.
  - **`validate/entity-handlers/databases`'s own `runValidate.ts` branch** was reading/checking for
    a flat `database.json` file name - changed to `metadata.json` to match what the generic
    sidecar machinery (`metadataFilePath`) actually writes, since every other subdirectory-based
    entity (`actions`, `prompts-partials`, ...) always names it that. No other change to that
    validate logic - still "just wire up the existing handler," per the earlier decision.
  - `watchEventFileName.ts`'s comments updated to mention `codeMapPath` - no logic change needed,
    its existing non-`codeField` fallback (match by extension) already covers it correctly.
- **`entityRegistry.ts`** gained a `"database-connections"` entry (displayName
  "Database Connections") - full CRUD via the same `api.connections.*` module as `"connections"`,
  `list()` via `listConnectionsByStrategy` filtered to `strategy === "auth0"` (server-side filter,
  unlike `"connections"`' client-side exclude), `codeMapPath: ["options", "customScripts"]`.
- **`requiredManagementScopes.ts`** gained a matching `"database-connections"` entry - same
  `read`/`create`/`update`/`delete:connections` family as `"connections"`, since both share the
  one real API resource.
- Build/test/lint all pass (1579 tests, 207 files). `npm run format` again picked up the same
  unrelated pre-existing drift as chunk 1 - reverted the same way.

## `enabled_clients` rework: the dedicated endpoint, not the deprecated field (2026-12-17)

User-reported: `enabled_clients` still wasn't coming through after the chunk-1 `get()`-refetch
fix. Root cause confirmed against a real tenant, not just the SDK's "deprecated" doc comment: the
plain `enabled_clients` field genuinely doesn't reliably come back on a GET at all anymore.
Decision: stop using it entirely (read and write), route exclusively through the real
`GET`/`PATCH /connections/{id}/clients` endpoints instead.

Built:

- **`management-api/connections/`** gained `get-connection-clients.ts`
  (`GET /connections/{id}/clients`) and `update-connection-clients.ts`
  (`PATCH /connections/{id}/clients`, `{client_id, status}[]` diff semantics, API-capped at 50
  entries/call - not enforced at this layer, see that file's own comment) + tests.
  `connections/index.ts` gained `getEnabledClients` (internally paginated, same
  `paginateAllCheckpoint` shape as `list()`) and `updateEnabledClients` (one PATCH call).
  `create-connection.ts`/`update-connection.ts` now strip `enabled_clients` from every request
  body instead of sending it.
- **`packages/core/src/management-api/concurrency.ts`** (+ test) - new, dependency-free
  `mapWithConcurrency` helper. Needed because `listConnectionsByStrategy` (below) is the first
  entity-level pattern in this project that fans out one or more requests per *record* rather than
  a fixed, small number of sub-resource calls - every individual request already retries on its
  own 429 (`retry.ts`), but nothing previously stopped an unbounded `Promise.all` from firing a
  large burst of simultaneous requests in the first place. Bounded to 5 at a time, matching
  `auth0-deploy-cli`'s own `CONCURRENT_CALLS`.
- **`packages/tenant-config/src/connectionsEntity.ts`** (new, + test) - moved
  `listConnectionsByStrategy` out of `entityRegistry.ts` into here (consistent with this project's
  own convention of putting composition logic in its own `<name>Entity.ts` file, not inline in the
  registry), now using `mapWithConcurrency`. Added `getConnectionRecord` (merges
  `getEnabledClients`' real result onto a plain `get()`, sorted, always set even to `[]`) and
  `syncEnabledClients` (diffs desired vs. actually-enabled, sends the diff as one or more chunked,
  **sequential** PATCH calls - not parallel, since these are writes to the same resource).
  `publishEnabledClients` is the new `entityRegistry.ts` `publishAfterWrite` for both entities -
  fires only when a local record specifies `enabled_clients` at all (even `[]`, a deliberate
  "clear it"); a record with no such field never touches the tenant's existing state.
- **`entityRegistry.ts`**: both `"connections"` and `"database-connections"` now call
  `getConnectionRecord`/`listConnectionsByStrategy` (imported from `connectionsEntity.ts`) for
  `get`/`list`, and `publishEnabledClients` for `publishAfterWrite`.
- Build/test/lint all pass (1597 tests, 211 files). `npm run format` picked up the same unrelated
  pre-existing drift as before - reverted the same way.

## Open items for chunk 3 (`generate`)

- Support generating a database connection **with custom scripts** sourced from the external
  templates repo (`../auth0-templates/templates`, one directory up from this repo - see
  `commands/generate.ts`'s own `resolveTemplatesDir`), not just a blank/built-in scaffold.
- Scripts' own names are fixed by Auth0 itself (the 9 `customScripts` keys - not something this
  project invented, see `connections/README.md`'s own list) - a generate flow doesn't need to ask
  "what do you want to call this script," just which of the 9 to include.
- **Open question, not yet resolved**: database connection scripts can contain secrets (e.g. a
  legacy user store's API key) that need to "operate like Actions" - keyword replacement from env
  var, don't write empty values. Investigated what already exists: `resolvePlaceholders`/
  `remaskPlaceholders` (`keywordPlaceholders.ts`) already apply generically to every entity's
  *push*, including a database connection's scripts (resolved from their sidecar files before
  `pushSingleFile` ever runs placeholder resolution) - no new code needed there, and a missing env
  var already throws rather than silently pushing blank. What's actually missing, and what Actions
  never needed (its own `secrets[].value` is never echoed back by the API at all, so this problem
  doesn't exist for it): **pull has no masking at all** - a script pulled fresh from a tenant would
  write a literal secret value straight into its local `.js` file if one's hardcoded there, with no
  `##NAME##` substitution. Needs the user's confirmation on scope/behavior before building.

## `options` needs its own scope (2026-12-17)

User-reported against a real tenant: `read`/`update:connections` alone don't fully gate `options`
- a pull doesn't error, it silently comes back with `options` empty/incomplete (for
`database-connections`, that also means `customScripts` never comes through). Not documented in
this project's own mirrored OpenAPI reference at all - a field-level scope Auth0 enforces outside
what the spec's per-operation scope list captures.

Note: an earlier working theory this session - that `pull --all` was aborting before reaching the
`"settings"` entity because `connections`/`database-connections` sit earlier in
`ENTITY_REGISTRY` and might be missing a scope - turned out not to be what the user meant by
"settings" at all. They meant a connection's own `options` (what the Dashboard's connection detail
page itself calls its "Settings" tab), not the tenant-wide `"settings"` entity. The "2 files for 1
connection" report was also resolved separately - the user was looking at the wrong tenant: no bug.

Added a second scope family for both `"connections"` and `"database-connections"` in
`requiredManagementScopes.ts`: `read:connections_options`/`update:connections_options` (plural
"connections" - corrected after an initial guess at the exact string), no delete variant.
Confirmed by the user against the Dashboard's own APIs tab scope picker. Documented in
`connections/README.md`.

Build/test/lint all pass (1597 tests, 211 files).

## Found and fixed, out of scope for this plan: unbounded fan-out across several pre-existing
composite entities (2026-12-17)

User-reported: "the rate limiting is not working properly... keeps calling until it fails."
Investigated with the actual console output - the failure wasn't in `connections` at all (both
`connections` and `database-connections` pulled cleanly, 1 file each, no warnings). It was
`prompts-partials` (unrelated to this plan, from project 009/010): `listPromptPartialsRecords`
fired all 10 prompt screens' GETs via a bare `Promise.all`, with no concurrency bound at all - the
per-request 429 retry (`retry.ts`) was working exactly as designed, but since all 10 fired
simultaneously, every one that got rate-limited retried on the same schedule in near-lockstep,
exhausting every request's own retry budget together rather than spreading out, and the pull
aborted (`pull --all`'s own entity loop has no try/catch, so nothing after `prompts-partials` in
`ENTITY_REGISTRY` order ran either).

Same bug class as what `connectionsEntity.ts`'s `listConnectionsByStrategy` was already the first
to guard against (chunk 2's `mapWithConcurrency`) - just discovered in older, previously-unrelated
code instead. Audited every other composite entity with the same "synthesize a list from several
independent GETs" shape and fixed every one with a fan-out large enough to matter:

- `promptPartialsEntity.ts` (10 prompts) - the one that actually failed for the user.
- `promptsTextEntity.ts` (every prompt x every enabled locale - confirmed the single largest
  fan-out in this project, well over 100 pairs possible) - fixed proactively, hadn't been reached
  yet in the user's own test run but was next in line and far worse.
- `attackProtectionEntity.ts` (6), `emailTemplatesEntity.ts` (14), `triggersEntity.ts` (~10),
  `mfaEntity.ts` (10 sub-resources on read, up to 8 factors on write) - fixed for consistency.
- `brandingEntity.ts` left alone - only 2 sub-resources, not a meaningful risk.

`DEFAULT_CONCURRENCY_LIMIT` (5, matching `auth0-deploy-cli`'s own `CONCURRENT_CALLS`) added to
`concurrency.ts` itself and reused by all of the above and by `connectionsEntity.ts` (which
previously had its own identical, now-redundant local constant). Existing tests for every touched
file passed unchanged (confirms behavior-equivalence, just bounded); added a dedicated
"never exceeds the limit" test to `promptPartialsEntity.test.ts` and `promptsTextEntity.test.ts`
specifically, the two highest-risk ones.

Build/test/lint all pass (1599 tests, 211 files).

## Status: chunks 1 and 2 done (`connections` and `database-connections` entities, both with full
CRUD, `enabled_clients` correctly read/written via the real non-deprecated endpoint, database
connections' custom scripts split into real sidecar files matching the pre-existing validate
convention). Still open before this can be considered fully verified: the "No `exportFields.ts`"
assumption needs checking against a real tenant pull. Chunk 3 (`generate` entity-handlers) is next,
with the open items above to resolve first.
