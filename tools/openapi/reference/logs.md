# logs

2 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path         | SDK call    | Scopes                     | Summary               | Notes                                              |
| ------ | ------------ | ----------- | -------------------------- | --------------------- | -------------------------------------------------- |
| GET    | `/logs/{id}` | `logs.get`  | read:logs, read:logs_users | Get a log event by id |                                                    |
| GET    | `/logs`      | `logs.list` | read:logs, read:logs_users | Search log events     | ⚠️ deprecated - see description in operations.json |
