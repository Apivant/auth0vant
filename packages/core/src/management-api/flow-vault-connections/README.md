# Flow Vault Connections

One file per Management API endpoint (`get-flow-vault-connection.ts`,
`list-flow-vault-connections.ts`, `create-flow-vault-connection.ts`,
`update-flow-vault-connection.ts`, `delete-flow-vault-connection.ts`), each a near-literal mirror
of its docs page: https://auth0.com/docs/api/management/v2/flows

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to flow vault connections.

Ported from `auth0-deploy-cli`'s own `flowVaultConnections.ts` handlers (directory and API) -
first of this project's three Flows-related entities, built in dependency order: this one first,
then `flows` (which references a connection by id), then `forms` (which references a flow by id) -
see `agents/plans/021 Add Forms, Flows, and Vault Connectors.md`.

## `app_id` picks the connector, and shapes `setup`

A vault connection's `app_id` (e.g. `SALESFORCE`, `SLACK`, `AUTH0`, `HTTP`, ...) names which
third-party (or first-party, for `AUTH0`) service the connection is for - confirmed against the
SDK's own `CreateFlowsVaultConnectionRequestContent`, a discriminated union of 20 app_id-specific
interfaces, each with its own `setup` shape (an API key, OAuth client credentials, a JWT, ...).
`create-flow-vault-connection.ts` takes that union type directly rather than re-typing it -
`app_id` decides which `setup` shape is valid, and the SDK's own types already encode that.

`app_id` is **not** updatable (confirmed against `UpdateFlowsVaultConnectionRequestContent`, which
only accepts `name`/`setup` - there is no app_id-less create either, so a connection's connector
can never change after creation, only be recreated as a new one).

## `setup` is fully write-only

None of `GetFlowsVaultConnectionResponseContent`/`CreateFlowsVaultConnectionResponseContent`/
`UpdateFlowsVaultConnectionResponseContent` carry a `setup` field at all, confirmed against the
SDK's own types - a get/list/create/update response never echoes back any part of it, not even a
masked subset. Same shape as `../phone-provider/`'s own `credentials` (see that README's own note):
whatever a push sends is never returned, so there's nothing for this module to strip on read
(unlike a client's `client_secret`, which the API does echo back and this layer has to filter out).
Restoring a local file's `setup` after a create/update response (so a push doesn't silently drop it
from disk) is a `packages/tenant-config` concern, not this layer - mirroring
`phoneProviderEntity.ts`'s own `{ ...response, credentials }` restoration.

## `list()` omits `environment`

`FlowsVaultConnectionSummary` (what `GET /flows/vault/connections` actually returns per item) has
no `environment` field, unlike `get`/`create`/`update`'s fuller response shape - confirmed against
the SDK's own types. A bulk `pull` writes this thinner shape to every local file; `pull --file`
(which calls `get()` for the one record it already knows the id of) gets the fuller shape instead.
Not worth an extra per-record `get()` call during a bulk pull to close this gap - `environment` is
optional and rarely set; revisit if that turns out wrong in practice.

## No `is_system` concept

Unlike `resource-servers`, a vault connection has no built-in/undeletable records - `delete` has no
guard of its own here. The real delete constraint this entity has (can't delete a connection a
flow still references) is a cross-entity concern enforced one layer up instead -
`deleteEntity.ts`'s own `assertNoFlowReferencesConnection`, which scans every local flow's
`actions[]` for a `connection_id` match before an actual delete (both `--file` and the
orphan-scan `--entity`/`--all` paths) - same shape as that file's own `unbindIfAction` for
actions/triggers. See `delete-flow-vault-connection.ts`'s own comment and
`packages/tenant-config/src/deleteEntity.ts`.

## Endpoints

- `get-flow-vault-connection.ts` - `GET /flows/vault/connections/:id`
- `list-flow-vault-connections.ts` - `GET /flows/vault/connections` (single page; `index.ts`'s
  `list` walks every page via `paginateAll`, same as `clients`)
- `create-flow-vault-connection.ts` - `POST /flows/vault/connections`
- `update-flow-vault-connection.ts` - `PATCH /flows/vault/connections/:id`
- `delete-flow-vault-connection.ts` - `DELETE /flows/vault/connections/:id`
