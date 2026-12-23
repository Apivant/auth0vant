# emails

4 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path               | SDK call                 | Scopes                | Summary                  | Notes |
| ------ | ------------------ | ------------------------ | --------------------- | ------------------------ | ----- |
| POST   | `/emails/provider` | `emails.provider.create` | create:email_provider | Configure email provider |       |
| DELETE | `/emails/provider` | `emails.provider.delete` | delete:email_provider | Delete email provider    |       |
| GET    | `/emails/provider` | `emails.provider.get`    | read:email_provider   | Get email provider       |       |
| PATCH  | `/emails/provider` | `emails.provider.update` | update:email_provider | Update email provider    |       |
