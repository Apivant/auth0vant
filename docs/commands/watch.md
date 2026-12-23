# demo watch

Watches local tenant config files and pushes changes as they're saved. Requires a `PUSH` or
`DELETE` tenant.

## Usage

```bash
demo watch [options]
```

| Flag                     | Description                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| `--tenant <name>`        | Tenant directory name (skips interactive selection).                                      |
| `--file <path...>`       | Watch only these files (prompts to choose if omitted).                                    |
| `--entity <name...>`     | Watch only these entity types.                                                            |
| `--all`                  | Watch every entity type that already has a local directory for this tenant.               |
| `--skip-pull-prompt`     | Don't prompt to pull local files before watching starts.                                  |
| `--validate-mode <mode>` | `off`, `on` (default), or `block` - see "Validate modes" below.                           |
| `--auto-deploy`          | Deploy each change immediately instead of queuing it for the idle menu's "Deploy" option. |

## What it does

Before watching starts, optionally refreshes whatever's about to be watched from the tenant
(unless `--skip-pull-prompt`) - just the files already local, not a full pull of everything live
on the tenant for an entity type. Run `demo pull` first if a local directory needs new records
seeded in before watching it. Then watches the chosen files/entities for changes:

- By default, a changed file is validated (see "Validate modes" below) and queued, visible in an
  idle menu with options to **Deploy** what's queued, toggle **auto-deploy**, cycle the
  **Validate** mode, or **Quit**. A **Generate** option is also listed.
- With `--auto-deploy`, each change is deployed as soon as it's detected instead of being queued.
- A file with no identifier yet is imported (created) rather than pushed as an update.
- Deploying a published `action-modules` version or an `actions` file re-runs the same
  module-version and trigger-binding reconciliation `push --import` does.
- Entity-type prompts show `<displayName> (<name>)` (e.g. `Applications (clients)`), sorted
  alphabetically by display name - `--entity`/`--file` still take the plain machine name
  (`clients`).

Quitting stops all file watchers and clears any pending timers.

## Validate modes

`--validate-mode` (default `on`) controls what happens before each deploy. It can also be cycled
mid-session from the idle menu's **Validate is OFF/ON/BLOCK** option, which steps through the
three in order.

- **`off`** - deploy without validating at all.
- **`on`** - before deploying, validate every currently-watched file (not just the one that
  changed) and print any `critical`/`important` findings - informational only, the deploy always
  proceeds regardless. `recommended`/`informational` findings are never shown here (run
  `demo validate` to see those).
- **`block`** - before deploying, validate just the changed file. A `critical`/`important` finding
  stops that deploy outright, with no override - fix the file and save again (or retry from the
  **Deploy** menu option) to re-validate.

Either mode re-reads the tenant's `.auth0vant.json` (`validate`'s skip config, and `tenant_tag`)
fresh before every validate pass, so an edit made mid-session - say, skipping a code you've
decided is a false positive - takes effect on the very next change, not just the next `watch` run.
