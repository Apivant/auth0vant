# demo delete

Permanently deletes records from Auth0 - the only command that does. Requires a `DELETE` tenant;
anything else (including a `PUSH` tenant) is rejected before anything happens. Run `demo init`, or
hand-edit `tenant_type` in `tenants/<name>/.auth0vant.json`, to make a tenant eligible.

## Usage

```bash
demo delete --tenant my-tenant --all              # every orphaned remote record, every entity type
demo delete --tenant my-tenant --entity clients    # orphaned remote records for one or more entity types
demo delete --tenant my-tenant --file "tenants/my-tenant/clients/My App.json"
```

| Flag                 | Description                                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--tenant <name>`    | Tenant directory name (skips interactive selection). With no `--tenant`, the interactive picker only lists `DELETE` tenants, printing how many non-`DELETE` tenants it hid.                                                                                                                 |
| `--file <path>`      | Delete only the one record a local file represents, both from the tenant and the local file itself. A local file never pushed has nothing to delete remotely, so only the local file is removed. A remote record that's already gone (404) doesn't block the local file from being removed. |
| `--entity <name...>` | For one or more entity types, delete every remote record that has no local file representing it (an "orphan"). A local file whose own id isn't live either is left alone and reported as a count, not deleted.                                                                              |
| `--all`              | Same, for every entity type that can actually be deleted at all.                                                                                                                                                                                                                            |
| `--yes`              | Skip the confirmation prompt - meant for scripting, not everyday use.                                                                                                                                                                                                                       |

With no mode flag, you're prompted to choose, same shape as `push`/`pull`'s own fallback. Every
mode confirms before deleting (listing exactly what it's about to remove), unless `--yes` is
passed - including which specific record to delete, even when there's only one candidate to choose
from; it's never skipped automatically. The "a specific entity" mode's own "Which entity type?"
step only lists entity types that actually have at least one local file right now - an entity type
whose directory exists but is empty (its last record was since deleted by hand, say) is left off
rather than offered and left to dead-end once picked.

## Deleting an Action

Deleting an `actions` record first unbinds it from every trigger it's currently bound to (scanned
live, not just the triggers its own local file lists) - the Management API refuses to hard-delete
an action that's still bound to one. Each trigger it's actually unbound from also gets its local
`tenants/<tenant>/triggers/<id>.json` file refreshed to match, before the action itself is deleted,
so that file doesn't keep claiming a binding (or even an action) that no longer exists.

An Action still referenced by another entity is a special case, in two different ways:

- **An event stream's own destination.** Auth0 binds it to the `event-stream` trigger as a side
  effect of that, which the unbind above deliberately doesn't scan (it's managed through the event
  stream instead - see the next section), so trying to delete one of these directly still 409s
  ("bound to a trigger").
- **A token exchange profile's own action.** Not a trigger-binding issue as such, but deleting the
  action would still leave the profile (a `token-exchange-profiles/<name>.json` file, scaffolded by
  `generate` but not yet pullable/pushable as its own entity) pointing at a dead reference, with no
  way for this command to clean that up the way it does for an event stream - there's no entity to
  delete it through.

The interactive `--file` picker hides every action referenced either way from the `actions` list
entirely, naming each one and why. `--file <path>`/the orphan-scan modes still refuse one of these
directly too, with a clear error, as a backstop for scripted use that bypasses the picker.

## Deleting an event stream

Deleting an `event-streams` record whose destination is an Action also deletes that Action -
unbound from the `event-stream` trigger first, then removed entirely (its own local file too, if
one still represents it locally). This is called out explicitly in the confirmation prompt before
anything happens, naming the Action that'll also go. A webhook/EventBridge destination deletes the
event stream alone, same as before.

## Deleting an API

A built-in system API (`is_system: true` - the Auth0 Management API, the Auth0 My Account API, or
any other Auth0-provisioned one) can never actually be deleted - the Management API itself refuses,
regardless of local config. The interactive `--file` picker hides every one of these from the
`resource-servers` list entirely, the same way it hides a still-referenced Action. `--file <path>`/
the orphan-scan modes still refuse one of these directly too, with the Management API's own clear
error naming it as a built-in API.

## What "can actually be deleted" excludes

- A singleton (`settings`, `branding-ulp`, ...) always exists, so there's never an orphan to scan
  for - `--entity`/`--all` leave it out entirely regardless; `--file` is its only path, and that
  only ever removes the local file. `email-provider`/`phone-provider` are the exceptions - each has
  a real `DELETE` endpoint, so its `--file` also removes it from the tenant, not just the local
  file.
- `prompts-partials`/`email-templates` have no delete endpoint - "removing" a prompt's partials or
  an email template is pushing blank content instead, so `--file`/`--entity`/`--all` still work
  for them, just via a push rather than a real delete call.
- `mfa`, `branding`, `attack-protection`, and `risk-assessments` have neither a real delete nor a
  blank-push fallback - there's genuinely nothing this command can do to one of their sub-resources
  remotely. All four are excluded from `--entity`/`--all`, and `--file` falls back to removing only
  the local file.
