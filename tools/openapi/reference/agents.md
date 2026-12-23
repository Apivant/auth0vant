# agents

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path           | SDK call        | Scopes        | Summary         | Notes |
| ------ | -------------- | --------------- | ------------- | --------------- | ----- |
| POST   | `/agents`      | `agents.create` | create:agents | Create an agent |       |
| DELETE | `/agents/{id}` | `agents.delete` | delete:agents | Delete an agent |       |
| GET    | `/agents`      | `agents.list`   | read:agents   | Get agents      |       |
| GET    | `/agents/{id}` | `agents.read`   | read:agents   | Get an agent    |       |
| PATCH  | `/agents/{id}` | `agents.update` | update:agents | Update an agent |       |
