# userBlocks

4 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                | SDK call                        | Scopes       | Summary                  | Notes |
| ------ | ------------------- | ------------------------------- | ------------ | ------------------------ | ----- |
| DELETE | `/user-blocks/{id}` | `userBlocks.delete`             | update:users | Unblock a user           |       |
| DELETE | `/user-blocks`      | `userBlocks.deleteByIdentifier` | update:users | Unblock by identifier    |       |
| GET    | `/user-blocks/{id}` | `userBlocks.list`               | read:users   | Get a user's blocks      |       |
| GET    | `/user-blocks`      | `userBlocks.listByIdentifier`   | read:users   | Get blocks by identifier |       |
