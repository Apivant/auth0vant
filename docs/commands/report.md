# demo report

Generates a report from a tenant's local config. Never writes to Auth0 - every report only ever
reads what's already local, except the **Tenants** report, which also tries a live, read-only
client-credentials token request per tenant.

## Usage

```bash
demo report [options]
```

| Flag                | Description                                                                 |
| --------------------- | -------------------------------------------------------------------------------- |
| `--tenant <name>`   | Tenant directory name (skips interactive selection), for a report that needs one. Ignored by a report that doesn't. |
| `--report <name>`   | Which report to generate (skips interactive selection): `clients`, `user-schema`, `tenants`. |
| `--no-file`         | Skip the prompt to save this report to a file.                                  |

Prints a bordered table to the terminal. For a report that supports saving (**Clients**, **User
schema** - see below), it then asks (unless `--no-file`) whether to also save the report's Markdown
content into a `reports/` directory (created if missing) at the project root; declining leaves
`reports/` untouched, and saving overwrites the previous report of the same name/tenant rather than
keeping a history - re-run the command for a fresh one. The **Tenants** report has no file output -
printing to the terminal is all it does, regardless of `--no-file`.

## Reports

- **Clients** (`clients`) - client names, descriptions, client IDs, and application types, built
  from local files. Requires `--tenant`.
- **User schema** (`user-schema`) - the project's `user-schema.ts` field definitions, flattened
  into one row per field for the terminal table. Not tenant-specific; throws if the project has no
  `user-schema.ts`.
- **Tenants** (`tenants`) - every local tenant's name, tenant type, and resolved domain, plus
  whether it's "ready" - whether its local M2M credentials can actually get a management token
  right now. A tenant missing a domain or M2M credentials is reported not-ready with why, without
  attempting a request at all.

A saved report's file content is plain Markdown; the terminal view is always a bordered table, not
Markdown.
