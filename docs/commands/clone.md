# demo clone

Clones an existing tenant's local config into a new or already-initialized tenant directory,
stripping identifiers so every copied record is ready to import as new.

## Usage

```bash
demo clone [options]
```

| Flag                  | Description                                                              |
| ---------------------- | -------------------------------------------------------------------------- |
| `--from <tenant>`     | Source tenant directory name (skips interactive selection).              |
| `--to <name>`         | Tenant directory name to clone into - new or existing (skips interactive prompt). |
| `--file <path...>`    | Clone only these existing local files.                                   |
| `--entity <name...>`  | Clone every local file for these entity types.                           |
| `--all`               | Clone every entity type that already has local files for the source tenant. |

Pass only one of `--file`, `--entity`, or `--all`. With none of them, you're prompted to choose
between cloning everything, specific entity types, or specific files.

## What it does

- Copies the chosen local files from the source tenant into the destination tenant's directory,
  with identifiers stripped so each copied record pushes as a brand-new record rather than
  updating the original.
- Any `##NAME##` secret placeholder carried over gets a blank entry added to the destination
  tenant's `.env` (never overwriting a value that's already there) - fill these in before pushing.
- Reports whether the destination tenant is already connected to Auth0 (domain, tenant type, and
  credentials all set) or still needs to go through `init`.

`clone` never asks for or writes a tenant's domain, tenant type, or M2M credentials itself - that's
`init`'s job, and a tenant can be cloned into either before or after `init`.

Entity-type prompts show `<displayName> (<name>)` (e.g. `Applications (clients)`), sorted
alphabetically by display name - `--entity`/`--file` still take the plain machine name (`clients`).

Once cloned, run `demo push --import` to actually create the copied records on the destination
tenant.
