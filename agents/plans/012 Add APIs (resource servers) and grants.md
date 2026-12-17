Previous plans for adding entities that might have good information for this:

- `agents/plans/006 Add all API entities.md`
- `agents/plans/009 Add universal login template and partials.md`
- `agents/plans/011 Add branding theme, text, and custom domains.md`
- `agents/plans/011 Add branding theme, text, and custom domains.md`

We're going to be adding functionality for:

- Resource servers - `tools/openapi/reference/resourceServers.md` (entity name `resource-servers`)
- Client grants - `tools/openapi/reference/clientGrants.md` (entity name `grants`)

Potentially relevant deployment logic may be in the following Deploy CLI files:

- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/clientGrants.ts`
- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/resourceServers.ts`

Please ask if there are any non-standard deployment patterns in the deploy CLI before moving forward.

Make sure to wire in the generate templates below:

- `/Users/joshcanhelp/Code/auth0-templates/templates/API > Generic for users`
- `/Users/joshcanhelp/Code/auth0-templates/templates/Grant > Management API > User Management`

---

**Agent notes (review pass, 2026-12-12, before any code written)**

Audience: an agent resuming this with no prior conversation history. This isn't documentation of
what exists yet (nothing in this plan is built) - it's what the review found and the open decisions
it surfaced. Re-read the actual code/SDK types before trusting anything below.

## Both are standard collections - `list`/`get`/`create`/`update`/`delete` map onto

`EntityDefinition` like `clients`/`custom-domains` already do, confirmed against the real SDK types
(`node_modules/auth0/dist/cjs/management/api/types/types.d.ts`'s `ResourceServer`/
`ClientGrantResponseContent`, `.../requests/requests.d.ts`'s Create/Update request types), not
carried over from deploy-cli assumptions. `search` (both entities) and
`clientGrants.organizations.list` have no deploy-cli precedent and map onto nothing in this
project's write path - same "leave out, revisit if needed" call as custom domains' `test`/`verify`
in project 011.

## Resource servers - the system-API guardrail is the real design question

Deploy-cli's handler (`auth0-deploy-cli/src/tools/auth0/handlers/resourceServers.ts`) special-cases
`is_system === true` resource servers (the built-in "Auth0 Management API" / "Auth0 My Account API"):

- Never creates or deletes one - silently drops it from the create/delete buckets with a warning,
  since the API itself would reject both.
- On update, restricts the payload to a small allowlist (`token_lifetime`, `proof_of_possession`,
  `skip_consent_for_verifiable_first_party_clients`, `subject_type_authorization`,
  `authorization_policy`, plus the obvious identity fields) for "Auth0 Management API"/"Auth0 My
  Account API" by name specifically - broader is_system records get a smaller strip (just `name`,
  which can't change on any is_system record).
- `is_system`/`client_id` are stripped on create, `identifier`/`client_id` stripped on update
  regardless of is_system (identifier is immutable post-creation for every resource server, not
  just system ones).

This project already has independent evidence it cares about the Management API resource server
specifically: `resolveTenantDomain.ts` reads it back out of `resource-servers/*.json` by `is_system`
to discover the tenant's own domain, and `validate/entity-handlers/resourceServers/
resourceServersManagementApiUserAccessAllowed.ts` already has a dedicated check for it. **Open
question**: port deploy-cli's full guardrail (skip create/delete, restrict update fields for system
APIs), or keep this entity's write path as plain passthrough and let a bad call surface as a clean
`printCliError` instead (the error-formatting work from project 011 exists specifically so an
API-level rejection isn't a stack trace)? Leaning toward porting at least the create/delete skip
(an unconditional `create`/`delete` call against the Management API resource server is just a
guaranteed-failing API call, not a meaningful user action to attempt), but the update-field
restriction is more deploy-cli-specific plumbing worth confirming before copying over.

## Client grants - local files already establish a convention worth preserving, not deciding fresh

Checked both `readGrants.ts` (`packages/app/src/readGrants.ts`, used by `routes/client/handler.ts`
to look up a client's own scopes) and the existing `generate/entity-handlers/grants.ts`
(`handleGrant`, already wired into `generate.ts`'s `"Grant"` type, pre-dating this plan): both treat
a local grant file's `client_id` as the **real client ID**, not deploy-cli's own
human-readable-name convention (deploy-cli dumps `client_id` as the client's `name` for
readability, converting back via `convertClientNamesToIds` at push time - see
`clientGrants.ts:processChanges`). Since this project's own generate handler already writes the
real id and a live consumer already reads it as the real id, **no name<->id resolution is needed
for client-grants' push path** - unlike actions' `modules[]`, this isn't a case of "the existing
precedent uses names, decide whether to port that." `audience` is likewise already the raw
identifier URL in both places, matching `CreateClientGrantRequestContent.audience` directly.

Immutable-on-update fields, confirmed directly against `UpdateClientGrantRequestContent` (which has
no `client_id`/`audience`/`subject_type`/`default_for`/`is_system` at all, not just "deploy-cli says
so"): `scope`, `organization_usage`, `allow_any_organization`, `authorization_details_types`,
`allow_all_scopes` are the only updatable fields. Deploy-cli's own `processChanges` goes further for
one specific case: when a locally-changed `subject_type` doesn't match the remote record (matched
via its `['client_id', 'audience']` identifier fallback), it converts that single record's update
into a delete+create pair instead, since subject_type can't be patched directly.

**Open question**: for this project's whole-record push model (no diffing/calcChanges - every push
is get-then-update against an already-identified record), what should happen when a local file
changes one of these immutable fields?

- (a) Strip them silently on update (matching how `custom-domains`/`action-modules` already strip
  other immutable fields on their own update paths) - a local edit to `audience`/`client_id`/
  `subject_type`/`default_for` would then just be ignored until the user deletes and re-generates
  the record themselves.
- (b) Detect the mismatch and have `update` perform delete+create itself (closer to deploy-cli's
  own behavior, but meaningfully more complex for an entity whose records otherwise never do this).
- (c) Leave the fields in the payload and let the API's own 400 response (now cleanly printed via
  `printCliError`, project 011) tell the user directly - no special-casing at all.

Related, smaller question: deploy-cli also validates `client_id`/`default_for` are mutually
exclusive and that `allow_all_scopes: true` forbids a non-empty `scope` - both are shapes the API
itself will reject (400) rather than silently accept wrong. Given project 011's investment in clean
API-error output specifically to avoid needing this kind of client-side pre-validation, is there
still a reason to duplicate these particular checks locally, or does `printCliError` cover it well
enough to skip them?

Not evaluated for porting (flagged, not decided either way): deploy-cli's defensive filtering of
client grants - always excluding the grant for whichever client_id was used to authenticate to the
Management API itself (so a push/delete pass can't accidentally revoke its own access), and an
optional third-party-client exclusion flag. Worth a quick check of whether this project's own
`.auth0vant.json`/credential model has an equivalent "the client this CLI runs as" concept before
deciding this is even applicable here.

## Generate - two different states for the two templates

- `Grant > Management API > User Management` - **handler already built and wired**
  (`generate/entity-handlers/grants.ts`'s `handleGrant`, `generate.ts`'s `"Grant"` branch), ahead of
  this plan. It writes a real `client_id`/`audience`-resolved local file today but has had nothing
  to push it anywhere, since `entityRegistry.ts` has no `"grants"` entry yet - wiring the entity is
  what makes this generate flow actually usable end to end, not new generate code.
- `API > Generic for users` - **no handler exists yet.** `getTemplateTypes` derives selectable
  types purely from template folder name prefixes, so "API" already appears in `generate`'s type
  picker today (nothing gates it on a handler existing) and selecting it currently dead-ends at
  `generate.ts`'s final `assert(false, "No handler implemented for type...")`. This plan needs a new
  `generate/entity-handlers/resourceServers.ts` (or similarly named) handler plus an `else if (type
=== "API")` branch in `generate.ts`, modeled on `handleClient`'s shape (read the template JSON,
  prompt for the identifying fields, write into `tenants/<tenant>/resource-servers/`).

## Decisions confirmed with the user (2026-12-13), before any code written

1. **Resource servers: port the full system-API guardrail.** Skip create/delete entirely for
   `is_system === true` records (including the "Auth0 Management API"/"Auth0 My Account API"
   names), and restrict `update`'s payload for those two named system APIs to the same allowlist
   deploy-cli uses, matching `auth0-deploy-cli/src/tools/auth0/handlers/resourceServers.ts` as
   closely as this project's write model allows.
2. **Client grants: no immutable-field stripping.** `audience`/`client_id`/`subject_type`/
   `default_for` are sent to `update` exactly as the local file has them - the API's own 400 for an
   unsupported field comes back through `printCliError` (project 011) rather than being
   silently dropped or auto-reconciled via delete+recreate.
3. **Client grants: no client-side shape validation.** The `client_id`/`default_for` mutual-
   exclusivity check and the `allow_all_scopes`-forbids-`scope` check are both left to the API's
   own 400 response, not duplicated locally.
4. **Client grants: no defensive filtering.** Neither deploy-cli's self-lockout guard (excluding
   the grant for whatever client this project itself authenticates as) nor the third-party-client
   exclusion flag are being ported for this pass.

## Built (2026-12-14 through 2026-12-16)

Both entities are built, tested, documented, and pushed/pulled against a real tenant
(`apivant-demo-00`) repeatedly during this work - several assumptions below turned out wrong on
first pass and were corrected against that real tenant rather than left as guesses. Re-read the
actual code before trusting field lists below; this is a summary, not the source of truth.

- **`packages/core/src/management-api/resource-servers/`** and **`client-grants/`** - full CRUD,
  one file per endpoint, same shape as every other entity module. `entityRegistry.ts` gained
  `"resource-servers"` (displayName "APIs") and `"grants"` (displayName "Client Grants") entries;
  `index.ts` (composition root) gained `api.resourceServers`/`api.clientGrants`.
- **`generate`**: new `generate/entity-handlers/resourceServers.ts` (`handleResourceServer`) wired
  as `generate.ts`'s `"API"` branch - reads the template's `api.json`, prompts for name/identifier,
  writes `tenants/<tenant>/resource-servers/<name>.json`. The pre-existing `Grant` handler
  (`generate/entity-handlers/grants.ts`) needed no changes - it was already correct, just had
  nothing to push to until `"grants"` existed as an entity.
- **Resource servers' system-API guardrail** (decision 1 above) is built, but **the editable
  allowlist for "Auth0 Management API"/"Auth0 My Account API" ended up much smaller than
  deploy-cli's own list, confirmed by direct, reverted pushes against the real tenant** - every
  field below was found by actually testing, not by reading deploy-cli's source:
  - `subject_type_authorization` - 400 "Field subject_type_authorization.client cannot be updated
    for identifier ...". Its `client` policy is fixed to `require_client_grant` for the Management
    API specifically.
  - `proof_of_possession` - 400 "proof_of_possession is not allowed for this resource server."
  - `authorization_policy` - 400 "Additional properties not allowed: authorization_policy" (schema-
    level rejection).
  - **Only `token_lifetime` and `skip_consent_for_verifiable_first_party_clients` are confirmed to
    actually work.** See `management-api/resource-servers/update-resource-server.ts`'s own comment
    and README - don't re-add any of the three above without testing again.
- **Client grants gained the same shape of `is_system` guard resource servers has, found as a gap
  during this same work** - `ClientGrantResponseContent.is_system` exists too ("this grant is a
  special grant created by Auth0. It cannot be modified or deleted directly"), and
  `auth0-deploy-cli`'s own handler filters these out of create/update/delete, which was missed when
  client-grants was first built. Fixed: `create`/`update` both refuse an `is_system` record
  outright (update has **no** partial-update carve-out, unlike resource-servers' own named-API
  allowlist - the API's wording doesn't leave room for one); `delete` fetches the record first to
  check, same two-request shape as resource-servers' own delete guard.
- **Client grants' checkpoint pagination had a real, user-hit bug**, found only once `pull --entity
  grants` was actually run against the real tenant: `GET /client-grants` returns a bare array with
  no params, but switches to an envelope (`{ next?, client_grants? }`) the moment `take` is
  included - which every page request does, to drive pagination - crashing with "Spread syntax
  requires ...iterable[Symbol.iterator] to be a function". Also wrong: the next-page cursor is an
  opaque `next` token the API returns, not the last item's own id (as first assumed). Fixed
  generically in `packages/core/src/management-api/pagination.ts`'s `paginateAllCheckpoint`, which
  now takes a `fetchPage` returning `{ items, next }` directly rather than a bare array - reusable
  by any future checkpoint-paginated entity (connections, client profiles, and client-grant
  organizations all share this same `{ next?, <items key> }` response shape per the SDK's own
  types). See `client-grants/README.md` for the full story.
- **Grants' local filename** is `<sanitized audience>-<sanitized client_id-or-default_for>`
  (audience first, per a later request) - a synchronous `fileName()` has no way to look up a
  friendlier name (a client's own `name`, an API's own `name`) without an extra API call, so this
  is the best available without one. Only exercised on a genuinely new pull (an existing local
  file keeps its name regardless of content - true for every entity, not grants-specific).
- **`resource-servers/index.ts`'s own `update()` signature was corrected** to declare
  `UpdateResourceServerParams & { is_system?: boolean }` explicitly, matching what
  `buildUpdateResourceServerRequest` actually branches on - it worked at runtime before this only
  because the one real call site happens to pass the full record through an `unknown` cast; the
  type now says so.
- **Checked `clone`/`generate`/`validate` against both new entities**:
  - `generate` - works fully (see above).
  - `validate` - `resource-servers` already had real checks wired (pre-dating this plan,
    unrelated); `grants` has **zero validate coverage** - not a regression, matches this project's
    existing norm for `branding`/`mfa`/`prompts-partials`, which are also registered entities with
    no dedicated checks yet.
  - `clone` - mechanically works (same generic plumbing every entity gets via
    `entity.create`/`clearArraysOnClone`), but found two real, concrete limitations, **not fixed as
    part of this plan**: cloning the Management API resource server keeps `is_system: true` intact
    (clone has no is_system awareness, so the resulting file can't be imported until hand-fixed -
    see this plan's own guard, built after this gap was found, for why); cloning a grant copies
    `client_id`/`audience` verbatim from the source tenant with no reference-resolution hook, so a
    cloned grant points at a client/API that doesn't exist in the destination tenant. Both are the
    subject of a **separate, not-yet-started plan**:
    `agents/plans/015 Generic cross-entity reference resolution for clone.md` - that plan also
    covers a generic solution the user wants (not just a one-off fix for these two entities), since
    this shape of problem will recur for any future entity with a cross-entity reference.

## Status: closed for this plan's own scope (resource servers + client grants, pull/push/generate).
Grants' validate coverage and the clone cross-reference problem are both known, intentionally
deferred gaps - see plan 015 for the latter; the former has no plan yet.
