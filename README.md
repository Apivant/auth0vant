# Auth0Vant

```
    ___         __  __    ____ _    __            __ 
   /   | __  __/ /_/ /_  / __ \ |  / /___ _____  / /_
  / /| |/ / / / __/ __ \/ / / / | / / __ `/ __ \/ __/
 / ___ / /_/ / /_/ / / / /_/ /| |/ / /_/ / / / / /_  
/_/  |_\__,_/\__/_/ /_/\____/ |___/\__,_/_/ /_/\__/
```

Auth0Vant is a tenant configuration, deployment, and testing tool built from years of experience using Auth0 primitives. The idea is to being able to make tenant changes locally and deploy them quickly, then provide an easy way to test them using a local application or demo them using a deployed one. This tool also builds on top of Auth0's Checkmate tool to validate a number of different parts of the tenant configuration.

See [Philosophy](#philosophy) for more information about how and why this was built.

## Documentation

Note that this README and the guides below are mostly hand-written. The command documentation is LLM-written but reviewed and tested. Other docs throughout the project are 100% LLM-written and maintained and are mainly meant for agents.

- [Getting started with a new project](<./docs/01%20Get%20started%20(new).md>)
- [Getting started with an existing project](<./docs/02%20Get%20started%20(existing).md>)

## Commands

### Configuration

Commands are all passed through a single CLI entry point and are called using the arguments below. Commands can be run in this repo directly:

```bash
tsx bin/demo.ts init
```

Once this module is installed in a project, the commmands are called via `node_modules`:

```bash
tsx node_modules/auth0vant/bin/demo.ts init

# ... or with a pre-configured npm script

npm run init -- --flag
```

The commands can also be ran with `npx` to initialize a new project before installing anything:

```bash
npx github:Apivant/auth0vant init
```

Available commands:

- [`init`](./docs/commands/init.md) - start a new project or add a new tenant
- [`generate`](./docs/commands/generate.md) - create entities locally, then deploy
- [`pull`](./docs/commands/pull.md) - get entites from a tenant
- [`push`](./docs/commands/push.md) - create or change entities in a tenant
- [`watch`](./docs/commands/watch.md)
- [`delete`](./docs/commands/delete.md)
- [`validate`](./docs/commands/validate.md)
- [`validate-list`](./docs/commands/validate-list.md)
- [`clone`](./docs/commands/clone.md)
- [`report`](./docs/commands/report.md)
- [`fix`](./docs/commands/fix.md)
- [`token`](./docs/commands/token.md)

### Demo app

Once you have a project created and tenant configuration pulled down, you can run the local application.

```bash
npm exec tsx serve.ts
```

This will use the `local_app_port` from the project `auth0vant.json` file and ...

## Other features

### Project config

A root-level `.auth0vant.json` (next to `package.json`, not inside a tenant directory) holds
settings for the app itself - the same app regardless of which tenant is active:

```json
{
  "local_app_port": 3333,
  "deployed_app_base_url": "https://my-demo.onrender.com",
  "slack_webhook_url": "https://hooks.slack.com/services/..."
}
```

- `local_app_port` - the port `npm run start` listens on. Defaults to `3000` if not set.
- `deployed_app_base_url` - this app's deployed URL, if it has one. Used alongside the local URL
  when adding a client's callback/logout/origin URLs (see `fix app-urls` in
  `packages/tenant`'s README) and when checking a client for missing ones at startup.
- `slack_webhook_url` - where the log-stream webhook (`/log-stream-webhook`, see `generate` >
  `Log Stream`) forwards incoming Auth0 log events. One Slack channel for the whole running app,
  not per-tenant, since this instance can have more than one tenant active across its lifetime.
  Required for that route to work at all - it 500s with a clear error if unset. Set
  `LOG_STREAM_AUTH_TOKEN` in the environment (not this file) to require that value as the
  endpoint's own `Authorization` header; left unset, the endpoint accepts any request.

### Debug logging

Set `AUTH0_LOG=debug` when running a command to see low-level detail (e.g. which fields a
read/write stripped) that's otherwise too noisy to print by default:

```bash
AUTH0_LOG=debug npm run push -- --tenant <name>
```

### Keyword replacement

Write `"##VAR_NAME##"` anywhere in a tenant's committed config files (including action/rule code) and it's resolved from that tenant's own `tenants/<name>/.env` at `import`/`push`/`watch` time - no mapping list or config file to declare it in first. If the named var is unset or blank in `.env`, the run stops before calling the API and names exactly which var is missing.

```json
{
  "secrets": [{ "name": "C360_CLIENT_ID", "value": "##C360_CLIENT_ID##" }]
}
```

For an entity with secrets (actions/action-modules), `push`/`import` also notices a secret with no value yet and offers to scaffold a `##NAME##` placeholder for it interactively, writing a blank entry for that var into the tenant's `.env` for you to fill in.

## Philosophy

There are many different ways to configure a tenant these days:

- The [Auth0 dashboard](https://auth0.com/docs/get-started/auth0-overview/dashboard)
- The [Auth0 CLI](https://auth0.com/docs/deploy-monitor/auth0-cli)
- The [Auth0 MCP](https://auth0.com/docs/get-started/auth0-mcp-server)
- The [Auth0 Deploy CLI](https://auth0.com/docs/deploy-monitor/deploy-cli-tool)
- The [Terraform provider](https://auth0.com/docs/deploy-monitor/auth0-terraform-provider)

The top three options allow you to easily change configuration directly, which is great for testing things quickly, but when those changes need to move to another tenant, like from a demo tenant to a client development one, you're stuck recreating it the same way. 

The bottom two have the benefit of being able to work with the configuration locally, which opens up a number of important benefits:

- It's easy to work with an agent and check their work before deploying
- You can create templates that can be used for future projects
- You can quickly validate your work using code and configuration scanners
- You can create a backup of tenant configuration in version control
- You can push branches for pull request reviews before merging

Terraform is what most large clients are using to push their configuration to lower environments and promote to higher ones. But this requires a translation layer between what the Auth0 Management API receives and returns, which needs to be updated as the endpoints do. 

That leaves the Deploy CLI, which is undermaintained and held back by backwards compatibility. What should be a simple task is often interrupted by unclear errors and unexpected behavior. Not the kind of thing that's easy to recommend to clients. 

**So I built Auth0Vant!**

Besides doing all of the above, I wanted an easy way to test that configuration in a repeatable way. So I also built a set of modules that reads the local configuration and serves up an application that can do the functionality in the tenant. This can be used to demo built tenant functionality and provide guidance for integration via code samples.

There is more functionality planned (see plans marked "[pending]" in [agents/plans](./agents/plans)) and I'm happy to accept PRs for the functionality you need!