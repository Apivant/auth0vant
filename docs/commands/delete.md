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
passed.

## What "can actually be deleted" excludes

- A singleton (`settings`, `branding-ulp`, ...) always exists, so there's never an orphan to scan
  for - `--entity`/`--all` leave it out entirely regardless; `--file` is its only path, and that
  only ever removes the local file. `email-provider`/`phone-provider` are the exceptions - each has
  a real `DELETE` endpoint, so its `--file` also removes it from the tenant, not just the local
  file.
- `prompts-partials`/`email-templates` have no delete endpoint - "removing" a prompt's partials or
  an email template is pushing blank content instead, so `--file`/`--entity`/`--all` still work
  for them, just via a push rather than a real delete call.
- `mfa`, `branding`, and `attack-protection` have neither a real delete nor a blank-push fallback -
  there's genuinely nothing this command can do to one of their sub-resources remotely. All three
  are excluded from `--entity`/`--all`, and `--file` falls back to removing only the local file.
