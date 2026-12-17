# demo validate

Runs local tenant config through a set of validation checks. No Management API calls - everything
it needs is already on disk.

## Usage

```bash
demo validate [options]
```

| Flag                   | Description                                                         |
| ----------------------- | --------------------------------------------------------------------- |
| `--tenant <name>`      | Tenant directory name (skips interactive selection).                |
| `--tenant-tag <tag>`   | Scopes environment-specific checks: `dev`, `stage`, `prod` (or `development`, `staging`, `production`). Defaults to the tenant's own `tenant_tag` in `.auth0vant.json` if omitted; the flag wins when both are set. |
| `--entity <name...>`   | Limit validation to one or more entity types; defaults to every entity type that has local data. Valid names: `clients`, `actions`, `action-modules`, `attack-protection`, `custom-domains`, `database-connections`, `email-templates`, `event-streams`, `pages`, `resource-servers`, `settings`. |
| `--show-passed`        | Also list every validation code that produced no findings for the selected entities. |
| `--verbose`            | Print each finding's code and the config property it checks.        |
| `--csv <dir>`          | Also write a CSV report into this (already-existing) directory.     |

See `demo validate-list` for the full list of checks `validate` can produce.
