# demo watch

Watches local tenant config files and pushes changes as they're saved. Requires a `PUSH` or
`DELETE` tenant.

## Usage

```bash
demo watch [options]
```

| Flag                   | Description                                                             |
| ----------------------- | ---------------------------------------------------------------------- |
| `--tenant <name>`      | Tenant directory name (skips interactive selection).                   |
| `--file <path...>`     | Watch only these files (prompts to choose if omitted).                 |
| `--entity <name...>`   | Watch only these entity types.                                         |
| `--all`                | Watch every entity type that already has a local directory for this tenant. |
| `--skip-pull-prompt`   | Don't prompt to pull local files before watching starts.               |
| `--no-validate`        | Push changed files without validating them first.                      |
| `--no-confirm`         | Push even when validation produces warnings, without asking first.     |
| `--auto-deploy`        | Deploy each change immediately instead of queuing it for the idle menu's "Deploy" option. |

## What it does

Before watching starts, optionally refreshes whatever's about to be watched from the tenant
(unless `--skip-pull-prompt`) - just the files already local, not a full pull of everything live
on the tenant for an entity type. Run `demo pull` first if a local directory needs new records
seeded in before watching it. Then watches the chosen files/entities for changes:

- By default, a changed file is validated and queued, visible in an idle menu with options to
  **Deploy** what's queued, toggle **auto-deploy**, run **Validate**, or **Quit**. A **Generate**
  option is also listed, but isn't wired up yet - picking it just prints a note saying so.
- With `--auto-deploy`, each change is deployed as soon as it's detected instead of being queued.
- If validation produces a `critical` or `important` finding on a changed file, you're asked to
  confirm before deploying it (unless `--no-confirm`); `recommended`/`informational` findings are
  never shown or confirmed here (run `demo validate` to see those). Deploying skips validation
  entirely with `--no-validate`.
- A file with no identifier yet is imported (created) rather than pushed as an update.
- Deploying a published `action-modules` version or an `actions` file re-runs the same
  module-version and trigger-binding reconciliation `push --import` does.
- Entity-type prompts show `<displayName> (<name>)` (e.g. `Applications (clients)`), sorted
  alphabetically by display name - `--entity`/`--file` still take the plain machine name
  (`clients`).

Quitting stops all file watchers and clears any pending timers.
