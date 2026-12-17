# Flows

One file per Management API endpoint (`get-flow.ts`, `list-flows.ts`, `create-flow.ts`,
`update-flow.ts`, `delete-flow.ts`), each a near-literal mirror of its docs page:
https://auth0.com/docs/api/management/v2/flows

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to flows.

Ported from `auth0-deploy-cli`'s own `flows.ts` handlers (directory and API) - second of this
project's three Flows-related entities, built in dependency order after `flow-vault-connections`
(a flow's own actions can reference a vault connection by id) and before `forms` (which references
a flow by id) - see `agents/plans/021 Add Forms, Flows, and Vault Connectors.md`.

## `actions` references stay as raw ids - no name resolution

A flow's `actions[]` is a discriminated union per connector type (confirmed against the SDK's own
`FlowAction`, one variant per `app_id` - `FlowActionSlack`, `FlowActionSalesforce`,
`FlowActionAuth0`, ...), and several variants carry a `connection_id` pointing at a
`flow-vault-connections` record, buried at whatever depth that action type happens to put it -
`auth0-deploy-cli`'s own handler resolves these to the connection's _name_ on export and back to
an id on import (a generic recursive object scan for any `connection_id` key, `findKeyPathWithValue`).
**This project deliberately doesn't do that** (confirmed with the user, 2026-12-16) - a flow's
`actions` are kept exactly as the API returns them, real ids included, the same "store the
identifier the API gave you" choice already made for `grants`' own `client_id`/`audience` (see
`packages/tenant-config/README.md`'s own note on that entity). `clone`'s cross-tenant reference
problem this creates is explicitly out of scope for now, to be addressed later together with the
generic cross-entity reference mechanism sketched in `agents/plans/015`.

## `list()` expands every record via `get()`

`FlowSummary` (what `GET /flows` actually returns per item) has no `actions` field at all - missing
the flow's entire actual behavior, confirmed against the SDK's own types. Unlike
`../flow-vault-connections/`'s own `list()` (which leaves its own gap, `environment`, unclosed -
matching `auth0-deploy-cli`'s own `getAllFlowConnections`, which doesn't expand either), this gap
is too large to leave: `index.ts`'s `list()` pages through `FlowSummary` as before, then calls
`get()` for each id and returns the full `Flow[]` - the same list-then-get expansion
`auth0-deploy-cli`'s own `FlowsHandler.getFlows` does, confirmed against its real source. This was
initially built the same thin way as `flow-vault-connections` and caught as a real bug once a bulk
pull was actually producing flows with no `actions` at all - `actions` isn't a minor gap the way
`environment` is.

## No `is_system` concept

Unlike `resource-servers`, a flow has no built-in/undeletable records - `delete` has no guard of
its own here. The real delete constraint this entity has (can't delete a flow a form still
references) is enforced by `deleteEntity.ts`'s own `assertNoFormReferencesFlow` - see
`delete-flow.ts`'s own comment.

## `executions` isn't wired in

The SDK also exposes `client.flows.executions.list/get/delete` (a flow's run history) - out of
scope here, same reasoning as `resource-servers`' own un-wired `search`: no `auth0-deploy-cli`
precedent, and it doesn't map onto a plain CRUD write anyway.

## Endpoints

- `get-flow.ts` - `GET /flows/:id`
- `list-flows.ts` - `GET /flows` (single page; `index.ts`'s `list` walks every page via
  `paginateAll`, same as `clients`)
- `create-flow.ts` - `POST /flows`
- `update-flow.ts` - `PATCH /flows/:id`
- `delete-flow.ts` - `DELETE /flows/:id`
