# tickets

2 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                          | SDK call                 | Scopes              | Summary                             | Notes |
| ------ | ----------------------------- | ------------------------ | ------------------- | ----------------------------------- | ----- |
| POST   | `/tickets/password-change`    | `tickets.changePassword` | create:user_tickets | Create a password change ticket     |       |
| POST   | `/tickets/email-verification` | `tickets.verifyEmail`    | create:user_tickets | Create an email verification ticket |       |
