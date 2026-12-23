I want to build out the ability to manage users that are defined in the tenant configuration. These will be configuration-defined users for tenants that are not tagged as production tenants. These should function mostly like the other entities with a few differences, called out below:

- It should allow a password property that can be set directly or via env var replacement using the system that's already there
- The Generate command should have an option to create a starter user schema file. Documentation on base profile fields is here (note the **update** tag for ones that can be used) - https://auth0.com/docs/manage-users/user-accounts/user-profiles/user-profile-structure - and it should prompt whether to add user metadata and app metadata, with names and properties available. Look into the openAPI tooling for a way to keep this up to date automatically
- Generating a new user should use the user schema file to prompt for questions. The command should fail if there is no user schema
- The validate command should verify the user JSON structure against a user-schema file, if one exists
- We should be able to hit management API endpoints specific for users with the script, like ones for sending out password resets emails or resetting MFA. See the following:
  - `tools/openapi/reference/tickets.md`
  - `tools/openapi/reference/jobs.md`
  - `tools/openapi/reference/users.md`
- The delete command should not allow deleting all remote users that are not defined locally. It should only allow deleting a remote and a local file at the same time (just the first option for delete) or deleting a remote user directly using an email/username