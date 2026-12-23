# jobs

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                       | SDK call                        | Scopes                   | Summary                                  | Notes |
| ------ | -------------------------- | ------------------------------- | ------------------------ | ---------------------------------------- | ----- |
| GET    | `/jobs/{id}/errors`        | `jobs.errors.get`               | create:users, read:users | Get job error details                    |       |
| GET    | `/jobs/{id}`               | `jobs.get`                      | create:users, read:users | Get a job                                |       |
| POST   | `/jobs/users-exports`      | `jobs.usersExports.create`      | read:users               | Create export users job                  |       |
| POST   | `/jobs/users-imports`      | `jobs.usersImports.create`      | create:users             | Create import users job                  |       |
| POST   | `/jobs/verification-email` | `jobs.verificationEmail.create` | update:users             | Send an email address verification email |       |
