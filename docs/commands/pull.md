# demo pull

Reads live from the Auth0 Management API and writes one JSON file per record to
`tenants/<name>/<entity>/<record name>.json`. Never writes back to Auth0.

## Usage

```bash
demo pull --tenant my-tenant --all              # every entity type pull supports
demo pull --tenant my-tenant --entity clients   # one or more named entity types
demo pull --tenant my-tenant --local            # only entity types already pulled locally
demo pull --tenant my-tenant --file "tenants/my-tenant/clients/My App.json"
```

| Flag                 | Description                                                                                                                                                                                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--tenant <name>`    | Tenant directory name (skips interactive selection).                                                                                                                                                                                                                                |
| `--file <path>`      | Re-fetch just the one record a local file already represents, identified by whatever that file has saved under the entity's id field. The local filename never changes, even if the record's name changed on the tenant since the last pull - only the file's content is refreshed. |
| `--entity <name...>` | Pull one or more entity types in full.                                                                                                                                                                                                                                              |
| `--local`            | Pull every entity type that already has a directory for this tenant.                                                                                                                                                                                                                |
| `--all`              | Pull every entity type this project supports.                                                                                                                                                                                                                                       |

With no mode flag, you're prompted to choose, then prompted again to narrow down to a specific
file or entity type.

## Entity types

`--all`/`--local` cover every entity type below. When prompted interactively ("Which entity
type?"), entities are shown as `<label> (<name>)` (e.g. `Applications (clients)`), sorted
alphabetically by label - the table below gives both:

| Shown as                 | `--entity` name          |
| ------------------------ | ------------------------ |
| Action Modules           | `action-modules`         |
| Action Triggers          | `triggers`               |
| Actions                  | `actions`                |
| APIs                     | `resource-servers`       |
| Applications             | `clients`                |
| Attack Protection        | `attack-protection`      |
| Branding                 | `branding`               |
| Client Grants            | `grants`                 |
| Connections              | `connections`            |
| Custom Domains           | `custom-domains`         |
| Database Connections     | `database-connections`   |
| Email Provider           | `email-provider`         |
| Email Templates          | `email-templates`        |
| Error Page               | `pages`                  |
| Event Streams            | `event-streams`          |
| Flows                    | `flows`                  |
| Forms                    | `forms`                  |
| MFA/Guardian             | `mfa`                    |
| Phone Provider           | `phone-provider`         |
| Phone Templates          | `phone-templates`        |
| Prompts - Partials       | `prompts-partials`       |
| Prompts - Settings       | `prompts-settings`       |
| Prompts - Text           | `prompts-text`           |
| Risk Assessments         | `risk-assessments`       |
| Roles                    | `roles`                  |
| Tenant Settings          | `settings`               |
| Universal Login Template | `branding-ulp`           |
| Vault Connections        | `flow-vault-connections` |

## Behavior to know

- Writes/overwrites a file per record currently in the tenant.
- A local file whose record was deleted on the tenant since the last pull is never removed
  silently - every pull mode prompts to delete it instead.
- A record that was renamed on the tenant is handled silently, since it's still the same record.
- A sub-resource not configured on the tenant (e.g. no Duo account under MFA, or a newer Attack
  Protection endpoint not available on this tenant's plan) is skipped rather than failing the pull.
- Live secrets and read-only fields are stripped before anything touches disk. A field a `GET`
  never echoes back (like a provider's secret key) is written locally as a `##PLACEHOLDER##`
  alongside a matching blank `.env` entry to fill in.
- A record's own `updated_at` is stripped before writing, since it bumps on every pull regardless
  of whether anything meaningful changed - see "Keeping `updated_at`" below to turn that off.

## Keeping `updated_at`

By default, `pull` strips a record's own `updated_at` field before writing it to disk - otherwise
it shows up as unrelated noise in a PR diff every time you pull, whether or not anything actually
changed. Set `.auth0vant.json`'s `keepUpdatedAt` to `true` to keep it instead:

```json
{
  "keepUpdatedAt": true
}
```

Works in either a tenant's own `tenants/<name>/.auth0vant.json` or the shared
`tenants/.auth0vant.json` (applies to every tenant unless a tenant's own file overrides it).
Defaults to `false`.

## What you end up with

After `init` and a `pull`:

```
my-project/
├── package.json
├── serve.ts
└── tenants/
    └── my-tenant/
        ├── .env
        └── clients/
            ├── My App.json
            └── Another App.json
```
