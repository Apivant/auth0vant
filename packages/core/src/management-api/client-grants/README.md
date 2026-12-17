# Client Grants

One file per Management API endpoint, named after the operation (`get-client-grant.ts`,
`list-client-grants.ts`, `create-client-grant.ts`, ...), each a near-literal mirror of its docs
page: https://auth0.com/docs/api/management/v2/client-grants

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to client grants.

Named after the real API resource (`clientGrants`/`/client-grants`), not the local directory this
project groups it under (`grants` - see `packages/tenant-config/src/entityRegistry.ts`'s own
`"grants"` entry) - same "allowed to differ" pattern as `custom-domains` reusing `api.customDomains`
without renaming it, or `branding-ulp` wrapping `management-api/universal-login-template/`.

## Scope

- `list`/`get`/`create`/`update`/`delete` - the standard collection operations, identified by `id`.
- `search` and `organizations.list` (the client-grant-to-organization association list) have no
  deploy-cli precedent and map onto nothing in this project's write path - left out, same
  reasoning as custom domains' `test`/`verify`.

## Checkpoint pagination, not offset

`list` paginates by `from`/`take`, not `page`/`per_page` - confirmed directly against the SDK's own
`ListClientGrantsRequestParameters`, which has neither offset param at all. `index.ts`'s `list()`
uses `paginateAllCheckpoint` (`../pagination.ts`), not `paginateAll` - the latter is offset-only and
wouldn't terminate correctly against this endpoint.

**Two things this got wrong on first pass, found by actually pulling against a real tenant rather
than reasoning from the request-side types alone** (a `pull --entity grants` crashed with "Spread
syntax requires ...iterable[Symbol.iterator] to be a function"):

- The response shape itself depends on whether `take`/`from` are present at all. A bare
  `GET /client-grants` (no params) returns a plain array, but the moment `take` is included -
  which every page request here does, to drive pagination - the API switches to an envelope:
  `{ next?: string, client_grants?: ClientGrant[] }` (confirmed directly against the SDK's own
  `ListClientGrantPaginatedResponseContent`, and by curling the live endpoint both ways). The
  first version of this code assumed the response was always a plain array and tried to spread it
  straight into an accumulator array - exactly the crash above, since `{ client_grants: [...] }`
  isn't itself iterable.
- The next page's cursor is an **opaque `next` token the API returns**, not the last item's own
  `id` - also confirmed against `ListClientGrantPaginatedResponseContent` (and the same
  `{ next?, <items key> }` shape recurs across every other checkpoint-paginated endpoint in this
  SDK: connections, client profiles, client-grant organizations). `paginateAllCheckpoint` now takes
  a `fetchPage` that returns `{ items, next }` directly - each entity normalizes its own envelope
  key (`client_grants` here) into that shape itself, so the pagination helper stays agnostic of
  what that key is named, the same way `paginateAll` stays agnostic of per-entity array keys.

## `client_id`/`audience` stay real ids, not names

`auth0-deploy-cli`'s own handler dumps a grant's `client_id` as the client's _name_ (for
readability in version control) and `audience` as the resource server's _name_, converting both
back to real ids/identifiers at push time. This project doesn't do that: both
`generate/entity-handlers/grants.ts` (the existing generate handler for this entity, pre-dating
this module) and `packages/app/src/readGrants.ts` (a live consumer) already treat a local grant
file's `client_id` as the real client id and `audience` as the real identifier URL - confirmed by
reading both before building this module, not assumed. So there's no name-to-id resolution hook
needed on this entity's push path, unlike actions' `modules[]`.

## No immutable-field reconciliation

`audience`/`client_id`/`default_for`/`subject_type` are all stripped on `update` (not accepted by
`UpdateClientGrantRequestContent` at all - confirmed by diffing the SDK types directly, not
assumed) - mechanically necessary for any update to succeed, the API rejects an unrecognized body
field outright. Beyond that mechanical strip, this project deliberately does **not** port
`auth0-deploy-cli`'s own reconciliation for a changed `subject_type` (delete the old grant,
recreate it with the new value) - an attempted local change to any of these four fields is simply
dropped; nothing detects or flags the mismatch. See
`agents/plans/012 [pending] Add APIs (resource servers) and grants.md` for the decision.

## System grants (`is_system: true`)

A system grant (per the SDK's own doc comment on `ClientGrantResponseContent.is_system`: "this
grant is a special grant created by Auth0. It cannot be modified or deleted directly") - e.g. the
grant backing this project's own Management API access - is guarded the same way
resource-servers' own built-in APIs are, found in the same review pass that found those:

- `create`/`update` both refuse a record marked `is_system` outright (a clear thrown error, not an
  API call) - unlike resource-servers' own `update`, there's **no partial-update carve-out** here;
  the API's own wording ("cannot be modified ... directly") doesn't leave room for one, so update
  is blocked entirely rather than restricted to an allowlist.
- `delete` can't know this from an id alone, so it fetches the record first (`index.ts`'s own
  `delete`) - the one place in this module that issues two requests for what's nominally a single
  operation, same shape as resource-servers'.

`auth0-deploy-cli`'s own handler filters `is_system` grants out of its create/update/delete buckets
entirely (`getType()`'s own `filterGrants`) - this is the one piece of that filtering this project
does port, unlike the "No defensive filtering" section below. The difference: `is_system` is a hard
API constraint (the call always fails regardless of local config), not an optional safety net.

## No client-side shape validation

`auth0-deploy-cli` validates two shape rules before ever calling the API: `client_id`/`default_for`
are mutually exclusive, and `allow_all_scopes: true` forbids a non-empty `scope`. Neither is
duplicated here - both are shapes the API's own 400 response already rejects clearly, and this
project's `printCliError` (built in project 011 specifically for this) surfaces that response
cleanly instead.

## No defensive filtering

`auth0-deploy-cli` also excludes, by default, the grant belonging to whatever `client_id` it
authenticates to the Management API as (so a push/delete pass can't revoke its own access), plus an
optional flag to exclude third-party-client grants entirely. Neither is ported - out of scope for
this pass (see the plan doc above).

## Endpoints

- `get-client-grant.ts` - `GET /client-grants/:id`
- `list-client-grants.ts` - `GET /client-grants` (single page; `index.ts`'s `list` walks every
  page via `paginateAllCheckpoint`)
- `create-client-grant.ts` - `POST /client-grants`
- `update-client-grant.ts` - `PATCH /client-grants/:id`
- `delete-client-grant.ts` - `DELETE /client-grants/:id`
