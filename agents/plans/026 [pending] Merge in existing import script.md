# Merge in import scripts

We have two existing import scripts that we need to merge into this tool. The main, abstracted tool is here:

/Users/joshcanhelp/Code/aid-auth0-import-tools

We also have a branch with streaming and upsert features that need to be merged in here:

/Users/joshcanhelp/Code/discounttire-dt-auth0-migration-updated

We need to merge in the existing abstracted tool first, then add the new funtionality from the branch. Those should all land here:

/Users/joshcanhelp/Code/auth0vant/packages/import

The first repo has multiple scripts that should be all merged into one import command with options:

- Validate
- Convert to JSON
- Import
- Delete users from source
- leave the delete users command out

The command should run like `serve.ts` where the config and customization is in a thin `import.ts` file that pulls in all the modules from `package/import`. The configuration options - COLUMNS, COMPUTED, and MYSQL - should be defined in this file (though they can be imported and read from elsewhere, if needed).  

This should use the existing tenant selector but look for a USER_IMPORT_CLIENT_ID and USER_IMPORT_CLIENT_SECRET first before looking at the default M2M client. If the USER_IMPORT client is used, then the management API token should not be cached. If using the default client, it will need to be a PUSH tenant type and have at least `create:users` and `read:users` scopes. The command should fail early if the required scopes aren't present and disable the delete users option if the `delete:users` scope is not present. 

The fix client grant tool should manage these scopes like it does with other required scopes.

docs/commands/fix.md

The computed and column properties need to be validated against the user schema, if one is present. This should run at the beginning of all command options and the process should not continue if it fails.

packages/core/src/tenantUserSchema.ts

User-facing command documentation goes here (please follow the existing examples):

docs/commands/import.md

Any command-specific documentation from the README should go in the file above. General configuration should go in the Auth0Vant README in it's own Import section. Example configurations and sources should go in `packages/import/examples`.



