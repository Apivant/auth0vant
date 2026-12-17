# Get started (new project)

This documentation is for starting from scratch with a new tenant or adding this tool to an existing tenant. If you are getting started with an existing Auth0Vant project, see [02 Get started (existing)](./02%20Get%20started%20(existing).md).

## 1. Create a tenant

If you already have a tenant created, skip to step 2.

If you want to create a new tenant under a partner agreement, follow the link below and sign in using your partner identity:

[demo.okta.com/demo](https://demo.okta.com/demo)

1. Select **Auth0**, then **Next**
2. Select **Start from scratch**. then **Next**
3. Enter a "Environment label" that's clear to you
4. Click **Advanced**, then enter a URL slug that is clear to you
5. Click **Create Demo** and follow the steps to get access to the tenant

If, instead, you want to create a pbulic cloud tenant, go here:

[auth0.com/signup](https://auth0.com/signup)

Make sure to pick a good tenant name and follow the steps to create the tenant.

## 2. Initialize the project locally

This tool comes with an [init command](./commands/init.md) that will build out the client project structure. It can be run from the public GitHub repo here:

```bash
npx github:Apivant/auth0vant init /path/to/new/project
```

This command prompts for everything it needs and create necessary files in the folder that was chosen. You will be asked for:

1. Local name for the tenant
2. The tenant type: `PULL` (read-only), `PUSH` (can deploy config changes), or `DELETE` (can delete entities)
3. The tenant's domain
4. Client ID and secret for a M2M application configured to call the Management API

Everything collected will be written in a tenant-specific `.auth0vant.json` file and an `.env` that's automatically ignored from git.

Re-running init is safe; it resumes partially-configured tenants, can create new tenants, and never overwrites local files if they already exist.

Now move to the new directory and install teh dependencies:

```bash
cd /path/to/new/project
npm install
```

## 3. Pull down existing configuration

Simply run the [pull command](./commands/pull.md) for all entities:

```bash
npm run pull -- --all
```

Since there is only one tenant configured, it will use that as the default. You should see a number of entites come down from the tenant, even if it's brand new.

## 4. Initialize git

If you did not start this project from an existing repo, it's important to check things into version control so you can see changes being made. This tool is compentent but still in beta so it's best to be cautious. The project comes with a default `.gitignore` that should exclude the `.env` file and cached management API token but always double-check before committing.

## 5. Make changes and push

You can make a change to one of the existing files or run the [generate command](./commands/generate.md) to create a new entity:

```bash
npm run generate
```

This has a number of default templates for different entity types. Try following the prompts to create an empty Post-Login Action. Once you're complete, import it into the tenant with the [push command](./commands/push.md):

```bash
npm run push -- --import
```

This will try and create the new Action, then write back the ID and any default fields.

## 6. Watch for changes

Running the [watch command](./commands/watch.md) will prompt you with a few options for what files you want to track changes and deploy. You can indicate what entity type you want to watch with a flag:

```bash
npm run watch -- --entity actions
```

You'll see a menu of options. Try clicking `a` to turn on auto-deploy, make a change in the Action you just created, and save the file. You should see a successful deployment in the terminal and see your changes reflected in the tenant.