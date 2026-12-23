# stats

2 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                  | SDK call                    | Scopes     | Summary                | Notes |
| ------ | --------------------- | --------------------------- | ---------- | ---------------------- | ----- |
| GET    | `/stats/active-users` | `stats.getActiveUsersCount` | read:stats | Get active users count |       |
| GET    | `/stats/daily`        | `stats.getDaily`            | read:stats | Get daily stats        |       |
