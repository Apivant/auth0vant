# Forms

One file per Management API endpoint (`get-form.ts`, `list-forms.ts`, `create-form.ts`,
`update-form.ts`, `delete-form.ts`), each a near-literal mirror of its docs page:
https://auth0.com/docs/api/management/v2/forms

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to forms.

Ported from `auth0-deploy-cli`'s own `forms.ts` handlers (directory and API) - last of this
project's three Flows-related entities, built in dependency order after `flow-vault-connections`
and `flows` (a form's nodes can reference a flow by id) - see
`agents/plans/021 Add Forms, Flows, and Vault Connectors.md`.

## `flow_id` references stay as raw ids - no name resolution

A form's `nodes`/`start`/`ending` can hold a `flow_id` pointing at a `flows` record, nested at
whatever depth that node type happens to put it - `auth0-deploy-cli`'s own handler resolves these
to the flow's _name_ on export and back to an id on import (a generic recursive object scan for
any `flow_id` key, `findKeyPathWithValue`). **This project deliberately doesn't do that** (same
choice already made for `flows`' own `connection_id` - see `../flows/README.md`'s own note): a
form's `flow_id` values are kept exactly as the API returns them, real ids included. Unlike
`flows`' own `connection_id` (at most one connector per flow seen so far), a single form commonly
references _several different_ flows at once (e.g. "Form > Change Email with Verification"
references four, by node) - `generate`'s own resolution step (see
`generate/entity-handlers/forms.ts`) has to handle that, unlike `flows`' own single-answer
shortcut.

## `list()` expands every record via `get()`

`FormSummary` (what `GET /forms` actually returns per item) has only
`id`/`name`/`created_at`/`updated_at`/`embedded_at`/`submitted_at` - no
`messages`/`languages`/`translations`/`nodes`/`start`/`ending`/`style` at all, confirmed against
the SDK's own types. That's the form's entire actual content, not a minor gap, so `index.ts`'s
`list()` pages through `FormSummary` as before, then calls `get()` for each id and returns the
full `Form[]` - the same list-then-get expansion `auth0-deploy-cli`'s own `FormsHandler.getForms`
does, confirmed against its real source. (Same shape of bug this entity's sibling, `flows`, had
too - `../flows/README.md`'s own note on the same fix.)

## No `is_system` concept

Unlike `resource-servers`, a form has no built-in/undeletable records - `delete` has no guard of
its own here. Nothing references a form by id either (forms sit at the top of this project's three
Flows-related entities' dependency order), so there's no cross-entity delete constraint to enforce
for this one, unlike `flow-vault-connections`/`flows`.

## Endpoints

- `get-form.ts` - `GET /forms/:id`
- `list-forms.ts` - `GET /forms` (single page; `index.ts`'s `list` walks every page via
  `paginateAll`, same as `clients`)
- `create-form.ts` - `POST /forms`
- `update-form.ts` - `PATCH /forms/:id`
- `delete-form.ts` - `DELETE /forms/:id`
