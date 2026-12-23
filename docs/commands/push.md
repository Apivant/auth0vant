# demo push

Pushes local tenant config to Auth0. Requires a `PUSH` or `DELETE` tenant - a `PULL` tenant is
rejected before anything happens.

## Usage

```bash
demo push [options]
```

| Flag                  | Description                                                                 |
| ---------------------- | -------------------------------------------------------------------------------- |
| `--tenant <name>`     | Tenant directory name (skips interactive selection). With no `--tenant`, the interactive picker only lists `PUSH`/`DELETE` tenants, printing how many `PULL` tenants it hid. |
| `--file <path>`       | Update just the one existing record a local file represents. Prompts to delete the local file instead of erroring if the record is gone from the tenant (404). |
| `--entity <name...>`  | Update every existing local record for one or more entity types. A new (not yet imported) local file is skipped and reported, not treated as an error. |
| `--all`               | Update every existing local record for every entity type that has a local directory.           |
| `--import`            | Create local files that don't have an identifier yet, instead of updating ones that do. Combine with `--entity`/`--all` to skip the one-or-all prompt within each entity. When more than one entity type is involved, they're imported in dependency order regardless of flag order. |
| `--yes`               | Skip the confirmation before bumping and redeploying any action affected by an action module version publish, skip the confirmation before binding a newly deployed action to its trigger(s) (always binding instead), and (during `--import`) decline any secret-placeholder-scaffold prompt rather than asking. |
| `--changed-only`      | Not implemented yet.                                                        |
| `--delete`            | Not implemented - use the separate `demo delete` command instead.          |

With no mode flag, you're prompted for one (a specific file, a specific entity type, everything, or
import new files).

## Importing new records

A local file with no value under the entity's id field is "new" and is never touched by a regular
push - only `--import` creates new records.

With no `--entity`/`--all`, `--import` lists every new file across every entity type directly, plus
an "All" option. With nothing new anywhere in the tenant, it prints that and exits immediately.

Importing a new `custom-domains` file prints the DNS record the tenant's response says to add for
verification. Only shown on import (create), not a later push/update of the same record.

**Every import goes through a pre-flight secret/placeholder check first.** Before calling the API
for a file:

- For an entity with secrets (`actions`/`action-modules`), any secret with no value at all yet
  prompts to scaffold a `##NAME##` placeholder, asking for the env var name (default: the secret's
  own name, uppercased).
- Whatever `##NAME##` placeholders end up referenced are checked against `.env` - a missing one
  gets a blank stub added and a warning naming every var that still needs a real value, and that
  file is skipped for this run rather than aborting the whole batch.
- Re-running import once the `.env` values are filled in picks it back up normally.
- `--yes` skips the secret-placeholder-scaffold prompt here, always declining it, since there's no
  way to supply an env var name non-interactively.

## Importing an Action

Importing a new `actions` file always deploys it, regardless of whether its local file has
`all_changes_deployed: true` - a later `push` of that same (now-existing) Action still only
redeploys when the local file says so. Once deployed, for each of its `supported_triggers` it isn't
already bound to, you're asked whether to bind it now - a "yes" binds it live and writes the
refreshed bindings straight into `tenants/<tenant>/triggers/<id>.json` too, so that file never goes
stale. `--yes` skips this confirmation and always binds. This is what lets generating an Action,
importing it, and having it actually running happen in one pass.

## Tenant-specific unwritable flags

`.auth0vant.json`'s `push.settings.unwritableFlags` lists tenant flags that Auth0 rejects on write
for this specific tenant only. Each one is stripped from `flags` right before a settings push.

```json
{
  "push": {
    "settings": {
      "unwritableFlags": ["enforce_client_authentication_on_passwordless_start"]
    }
  }
}
```
