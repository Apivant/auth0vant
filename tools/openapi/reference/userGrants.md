# userGrants

3 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path           | SDK call                    | Scopes        | Summary                   | Notes |
| ------ | -------------- | --------------------------- | ------------- | ------------------------- | ----- |
| DELETE | `/grants/{id}` | `userGrants.delete`         | delete:grants | Delete a grant by id      |       |
| DELETE | `/grants`      | `userGrants.deleteByUserId` | delete:grants | Delete a grant by user_id |       |
| GET    | `/grants`      | `userGrants.list`           | read:grants   | Get grants                |       |
