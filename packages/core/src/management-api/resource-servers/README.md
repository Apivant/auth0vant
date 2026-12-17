# Resource Servers

One file per Management API endpoint, named after the operation (`get-resource-server.ts`,
`list-resource-servers.ts`, `create-resource-server.ts`, ...), each a near-literal mirror of its
docs page: https://auth0.com/docs/api/management/v2/resource-servers

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to resource servers.

## Scope

- `list`/`get`/`create`/`update`/`delete` - the standard collection operations, identified by
  `id` (not `identifier`, which is the audience URL a tenant assigns and is immutable once set -
  see `entityRegistry.ts`'s own comment on the same choice).
- `search` has no deploy-cli precedent and maps onto nothing in this project's write path - left
  out, same reasoning as custom domains' `test`/`verify` (see
  `agents/plans/011 Add branding theme, text, and custom domains.md`).

## No `exportFields.ts`

Nothing in `ResourceServer`'s GET/LIST response is a live secret that must never reach a local
file - `signing_secret` (the HS256 symmetric signing secret) is the one sensitive field here, but
the API itself never echoes it back on any read, so there's nothing to strip. A local file that
sets it keeps that value only until the next pull overwrites the record with what the API actually
returns (which won't have it) - same one-way-write shape as any field with no GET equivalent,
nothing specific to this entity. Every other field is real config or read-only reference data
(`id`, `client_id`), kept in local config the same way `clients` keeps `created_at`/`updated_at`.

## System APIs (`is_system: true`)

Every tenant has at least two built-in resource servers Auth0 provisions itself - "Auth0
Management API" and "Auth0 My Account API" - plus possibly others, all with `is_system: true`.
Ported from `auth0-deploy-cli`'s own `ResourceServersHandler`, confirmed against its actual current
source rather than assumed:

- **`create`/`delete` both refuse an `is_system` record outright** (a clear thrown error, not an
  API call) - these records already exist on every tenant and the API rejects both operations for
  them regardless of what local config says. `delete` can't know this from an id alone, so it
  fetches the record first (`index.ts`'s own `delete`) - the one place in this module that issues
  two requests for what's nominally a single operation.
- **`update` restricts the payload** once it sees `is_system: true` on the local record (stripped
  before it's sent, like every other read-only field):
  - "Auth0 Management API"/"Auth0 My Account API" by name: only `token_lifetime` and
    `skip_consent_for_verifiable_first_party_clients` are kept - everything else the API rejects
    outright for these two, including `name` itself. **Three fields from `auth0-deploy-cli`'s own
    allowlist are deliberately not on this list**, each confirmed rejected by an actual push
    against a real tenant's Management API resource server (`AUTH0_LOG=debug npm run push`, then
    reverted) rather than assumed from deploy-cli's source:
    - `subject_type_authorization` - `400 Field subject_type_authorization.client cannot be
updated for identifier "..."`. Its `client` policy is fixed to `require_client_grant` for
      the Management API specifically (how M2M access to it always works).
    - `proof_of_possession` - `400 proof_of_possession is not allowed for this resource server.`
    - `authorization_policy` - `400 Additional properties not allowed: authorization_policy` - a
      schema-level rejection, not even a semantic one.

    Don't re-add any of these three without testing again - `auth0-deploy-cli`'s own allowlist
    isn't a reliable source for what this API version actually accepts for these two named
    system APIs.

  - Any other `is_system` record (Auth0 may ship others this project hasn't seen): only `name` is
    additionally dropped - the one restriction confirmed to apply universally to every system
    resource server, without guessing at a full allowlist for APIs not seen yet.

`validate/entity-handlers/resourceServers/resourceServersManagementApiUserAccessAllowed.ts`
already has an independent check specific to the Management API resource server, and
`resolveTenantDomain.ts` reads it back out of a pulled `resource-servers/*.json` file (by
`is_system`, not by name) to discover a tenant's own domain - this project already treats that one
record as special in more than one place.

## Endpoints

- `get-resource-server.ts` - `GET /resource-servers/:id`
- `list-resource-servers.ts` - `GET /resource-servers` (single page; `index.ts`'s `list` walks
  every page via `paginateAll`, same as `clients`)
- `create-resource-server.ts` - `POST /resource-servers`
- `update-resource-server.ts` - `PATCH /resource-servers/:id`
- `delete-resource-server.ts` - `DELETE /resource-servers/:id`
