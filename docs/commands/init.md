# demo init

Scaffolds a new project directory and connects it to an Auth0 tenant. This is the only command
meant to run before anything else is cloned or installed.

## Usage

```bash
demo init [dir]
```

| Argument | Description                                                                             |
| -------- | ---------------------------------------------------------------------------------------- |
| `dir`    | Optional. Project folder to scaffold into. If omitted, you're prompted for one (defaults to the current directory). |

There are no flags - `init` prompts for everything else it needs.

Re-running `init` is safe: it offers to resume any half-configured tenant instead of starting over,
and never overwrites a project file that already exists (`.gitignore` is the one exception -
missing secret patterns are appended to it even if it already exists). A single run works through
every tenant you want to touch, not just one - see step 3 below.

## What it asks for

1. **Project folder** - created if missing.
2. **Project files** - `package.json`, `serve.ts`, `eslint.config.js`, `jest.config.js`,
   `.gitignore` are written if not already present.
3. **Tenant folder** (`tenants/<name>/`) - for each existing tenant that isn't fully configured
   yet, you're asked whether to resume its setup; decline one and it moves on to the next. Once
   every incomplete tenant has been resumed or skipped, you're asked whether to add a new tenant.
   This repeats - after finishing one tenant (or adding a new one), it loops back to check what's
   left - until you decline adding another, so one `init` run can finish several tenants in a row
   instead of exiting after the first.
4. **Local app port** - only asked once per project, the first time there's no root
   `.auth0vant.json` yet.
5. **Tenant type** - `PULL`, `PUSH`, or `DELETE` (each level includes everything the one before it
   can do).
6. **Tenant domain** - checked for reachability before moving on; a bad domain re-prompts instead
   of failing the whole run.
7. **M2M client ID/secret** - verified live by requesting a token and checking its scopes; warns
   if a `PULL` tenant's client has any non-read scope.

## What gets created

In the project folder: `package.json`, `serve.ts`, `eslint.config.js`, `jest.config.js`,
`.gitignore` (ignoring `node_modules` and every tenant's secrets), and `.auth0vant.json`
(`local_app_port`, plus empty `deployed_app_base_url`/`slack_webhook_url` placeholders to fill in
by hand once known).

In `tenants/<name>/`: `.env` (`TENANT_DOMAIN`/`M2M_CLIENT_ID`/`M2M_CLIENT_SECRET`) and
`.auth0vant.json` (`domain`/`tenant_type`).

A scaffolded project's `package.json` depends on `auth0vant` as a sibling checkout
by default. `npm run modules:remote` switches it to this repo's own `main` branch on GitHub
instead; `npm run modules:local` switches back.
