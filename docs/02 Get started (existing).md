# Get started (existing project)

Use this documentation when you are getting started on an existing Auth0Vant project.

## 1. Install dependencies

Ensure that the project is configured to run from modules pulled from a remote GitHub repo, then install.

```bash
npm run modules:remote
npm install
```

## 2. Initialize the project locally

This tool comes with an [init command](./commands/init.md) that will use existing configuration to create a new M2M connection for your local machine.

```bash
npm run init 
```

Running this within an existing project from a fresh `git clone` will look through the local tenants and look for tenants that are not fuklly configured. 

Choose the current directory for the **Project folder**, then, for the tenant that you're going to work on, select `y` when prompted and add the credentials. Skip any tenants that you're not going to be configuring.

## 3. Pull down existing configuration

Simply run the [pull command](./commands/pull.md) for all entities:

```bash
npm run pull -- --all
```

If there is more that one tenant in the project, you'll be asked to select a tenant. To skip this prompt and always pull for a specific tenant, add a `--tenant` flag.

```bash
npm run pull -- --all --tenant folder-name
```

## 4. Make changes and push

You should not be able to make changes in local files and push them to the tenant.

Use the [push command](./commands/push.md) to push your local changes to the tenant. You can scope it by entity type, like pushing all Actions, or by a single file. Running the command by itself will let you select the tenant to push to and the entity or entities you want to push.

```bash
npm run push
```

Running the [watch command](./commands/watch.md) will prompt you with a few options for what files you want to track changes and deploy. 

```bash
npm run watch
```

You'll see a menu of options. If you're working with a development tenant, try clicking `a` to turn on auto-deploy, make a change in a local file, and save the file. You should see a successful deployment in the terminal and see your changes reflected in the tenant.