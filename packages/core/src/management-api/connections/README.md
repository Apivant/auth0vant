# Connections

One file per Management API endpoint, named after the operation (`get-connection.ts`,
`list-connections.ts`, `create-connection.ts`, ...), each a near-literal mirror of its docs page:
https://auth0.com/docs/api/management/v2/connections

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to connections.

This one module backs two separate `entityRegistry.ts` entries - `"connections"` and
`"database-connections"` - which split the single underlying resource by `strategy` (`"auth0"` is
a database connection, everything else isn't). See
`agents/plans/024 Add connections entity.md` for why.

## Scope

- `list`/`get`/`create`/`update`/`delete` - the standard collection operations, identified by `id`.
  This is the full surface `auth0-deploy-cli`'s own `connections.ts`/`databases.ts` handlers
  cover, except `enabled_clients` - see below for why that one field moved off this surface
  entirely.
- `getEnabledClients`/`updateEnabledClients` - the real, non-deprecated way to read and write which
  clients a connection is enabled for (see below).
- `checkStatus`, `keys.*`, `directoryProvisioning.*`, and `scimConfiguration.*` all have no
  deploy-cli precedent and map onto nothing in this project's write path - left out, same reasoning
  as custom domains' `test`/`verify`.

## `options` needs its own scope, beyond `read`/`update:connections`

Reported by the user against a real tenant (2026-12-17): `read:connections`/`update:connections`
alone don't fully gate `options` - a pull doesn't error, it silently comes back with `options`
empty or incomplete instead (for `database-connections`, that also means `customScripts` never
comes through, since it lives inside `options`). This isn't in this project's own mirrored OpenAPI
reference (`tools/openapi/reference/connections.md`) at all - it's a field-level scope Auth0
enforces outside what the spec's per-operation scope list captures, so there was no way to find
it ahead of testing against a real tenant. `requiredManagementScopes.ts` now lists a second scope
family for both `"connections"` and `"database-connections"` -
`read:connections_options`/`update:connections_options` (plural "connections", confirmed against
the Dashboard's own APIs tab scope picker), no delete variant - so `demo fix client-grant-scopes`
picks it up.

## `enabled_clients`: the dedicated endpoint only, never the deprecated plain field

`enabled_clients: string[]` is technically a plain field on
`CreateConnectionRequestContent`/`UpdateConnectionRequestContent`/`GetConnectionResponseContent`
(confirmed directly against the installed SDK's own types) - the original plan here was to use
it, since it looked like a same-call alternative to a separate `GET`/`PATCH /connections/{id}/clients`
pair. **Confirmed against a real tenant (2026-12-17) that the plain field doesn't reliably come
back on a GET at all**, not just that the SDK marks it deprecated - so this module stops relying on
it for both reads and writes:

- `create-connection.ts`/`update-connection.ts` now strip `enabled_clients` from every request body
  (even though the type still accepts it) - it's never sent through the plain field.
- `get`/`list` never surface it either - a bare `get()`/`list()` result simply doesn't have it.
- `getEnabledClients`/`updateEnabledClients` wrap the real, documented-as-current
  `GET`/`PATCH /connections/{id}/clients` pair instead. `getEnabledClients` is internally
  paginated (same `paginateAllCheckpoint`/`{ next?, clients? }` envelope shape as `list()`
  itself). `updateEnabledClients` is a thin one-call wrapper around a single PATCH - it does
  **not** enforce the API's own 50-entries-per-call limit itself (see that file's own comment);
  chunking a larger diff is the caller's job.
- `packages/tenant-config/src/connectionsEntity.ts` is where all of this actually gets used:
  `getConnectionRecord` merges `getEnabledClients`' real result onto a plain `get()` as
  `enabled_clients` (sorted, always set - even to `[]` - never left for the stale plain field to
  fill in); `syncEnabledClients` diffs a local file's desired list against what's actually enabled
  right now and sends the result as one or more chunked, sequential (not parallel) PATCH calls;
  `publishEnabledClients` is `entityRegistry.ts`'s `publishAfterWrite` for both `"connections"` and
  `"database-connections"` - it's what actually calls `syncEnabledClients` after a normal
  create/update, and only fires when the local record specifies `enabled_clients` at all (an
  array, possibly empty - a deliberate "clear it" is still a real instruction, not "leave it
  alone"; a record with no such field never touches the tenant's existing state).

## Bulk pull is rate-limit-aware, not just per-request-retry-aware

Every individual request already retries on its own 429 with backoff (see `../retry.ts`), but that
alone doesn't stop a bulk operation from firing a large burst of simultaneous requests in the first
place. `connectionsEntity.ts`'s `listConnectionsByStrategy` is the first entity-level pattern in
this project that fans out one (now two - `get()` plus `getEnabledClients()`) request per record
rather than a fixed, small number of sub-resource calls, so it bounds that fan-out via
`../concurrency.ts`'s `mapWithConcurrency` (5 connections at a time, matching
`auth0-deploy-cli`'s own `CONCURRENT_CALLS`) instead of an unbounded `Promise.all`.
`syncEnabledClients`'s own chunked PATCH calls are sent one at a time, sequentially, for the same
reason (and because they're writes to the same resource, where order matters more than speed).

## No `exportFields.ts` (assumed, not yet confirmed)

Nothing in a connection's GET response is expected to be a live secret that must never reach a
local file, by analogy with resource-servers' `signing_secret` - most connection-strategy secrets
(social/enterprise `client_secret`, SMTP credentials, etc.) are typically write-only fields the
API doesn't echo back. **Not yet confirmed against a real tenant** for every strategy in scope -
revisit this once a real pull has been run and diffed, same verification `attack-protection` did
for its own captcha secrets before deciding whether a merge-back pattern was needed.

## Checkpoint pagination, not offset

Same shape as `client-grants` - `list` paginates by `from`/`take`, not `page`/`per_page`.
`index.ts`'s `list()` uses `paginateAllCheckpoint`, unwrapping the `{ next?, connections? }`
envelope that appears the moment `take` is included in the request (not assumed - the client-grants
module already confirmed this same envelope shape recurs across connections/client-grants/client
profiles in `../client-grants/README.md`).

## `database-connections`' custom scripts

`options.customScripts` (database connections only - `strategy: "auth0"`) holds real inline
source per script (`login`, `create`, `verify`, `get_user`, `change_password`, `delete`,
`change_email`, `change_username`, `change_phone_number`), not ordinary config. Unlike
`actions`/`action-modules` (one field, `codeField`) or `prompts-partials` (the _entire_ record is
nothing but inline source, `nestedCodeFields`), this is a record that's mostly ordinary connection
config plus one named sub-object of code strings - a new primitive,
`entityRegistry.ts`'s `codeMapPath`, was added for it (see that file's own doc comment and
`localEntityFiles.ts`'s `writeCodeMapFields`/`readCodeMapFields`). Each script is written to its
own sidecar file next to `metadata.json`, with the sub-object's entry replaced by a path relative
to the connection's own folder (`"./login.js"`, not `tenantDir`-relative) - matching
`auth0-deploy-cli`'s own `databases.ts` convention exactly, which is also what
`validate/entity-handlers/databases/index.ts`'s pre-existing (and, until this entity existed,
unreachable) `runValidate.ts` branch already expects to read back.

## Endpoints

- `get-connection.ts` - `GET /connections/:id`
- `list-connections.ts` - `GET /connections` (single page; `index.ts`'s `list` walks every page
  via `paginateAllCheckpoint`)
- `create-connection.ts` - `POST /connections`
- `update-connection.ts` - `PATCH /connections/:id`
- `delete-connection.ts` - `DELETE /connections/:id`
- `get-connection-clients.ts` - `GET /connections/:id/clients` (single page; `index.ts`'s
  `getEnabledClients` walks every page via `paginateAllCheckpoint`)
- `update-connection-clients.ts` - `PATCH /connections/:id/clients`
