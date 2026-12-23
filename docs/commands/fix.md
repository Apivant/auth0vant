# demo fix

Applies a targeted fix to a tenant. Most subcommands only touch local config files (run
`demo push` afterward to deploy whatever changed); `client-grant-scopes` is the one exception and
calls the Auth0 Management API directly.

Run `demo fix` with no subcommand for a menu to pick which fix to run.

## demo fix app-urls

Adds this app's callback/logout/origin URLs to every local client under the selected tenant's
`clients/` directory that's missing them - for both the dev URL (`local_app_port` in the project's
root `.auth0vant.json`, defaulting to port `3000`) and the deployed one (`deployed_app_base_url`,
if set). A client already up to date is left untouched, and a client with no `client_id` yet
(copied in from elsewhere, not yet pushed) is skipped rather than given a broken callback URL.

### Usage

```bash
demo fix app-urls [options]
```

| Flag              | Description                                                                 |
| ------------------ | ------------------------------------------------------------------------------ |
| `--tenant <name>` | Tenant directory name (skips interactive selection) - picks which tenant's clients get fixed, not where the port/deployed URL come from. |

## demo fix client-grant-scopes

Checks this tenant's M2M application's client grant has the scopes this tool needs for this
tenant's type and every entity it manages, and fixes it (adding what's missing, removing what's
not) - the same check `init` runs automatically. Calls the Auth0 Management API directly; there's
nothing to `push` afterward.

### Usage

```bash
demo fix client-grant-scopes [options]
```

| Flag              | Description                                           |
| ------------------ | --------------------------------------------------------- |
| `--tenant <name>` | Tenant directory name (skips interactive selection). |
