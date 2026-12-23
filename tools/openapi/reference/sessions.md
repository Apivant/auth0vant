# sessions

4 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                    | SDK call          | Scopes                                 | Summary           | Notes |
| ------ | ----------------------- | ----------------- | -------------------------------------- | ----------------- | ----- |
| DELETE | `/sessions/{id}`        | `sessions.delete` | delete:sessions                        | Delete session    |       |
| GET    | `/sessions/{id}`        | `sessions.get`    | read:sessions                          | Get session       |       |
| POST   | `/sessions/{id}/revoke` | `sessions.revoke` | delete:sessions, delete:refresh_tokens | Revokes a session |       |
| PATCH  | `/sessions/{id}`        | `sessions.update` | update:sessions                        | Update session    |       |
