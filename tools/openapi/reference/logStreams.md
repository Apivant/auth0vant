# logStreams

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                | SDK call            | Scopes             | Summary              | Notes |
| ------ | ------------------- | ------------------- | ------------------ | -------------------- | ----- |
| POST   | `/log-streams`      | `logStreams.create` | create:log_streams | Create a log stream  |       |
| DELETE | `/log-streams/{id}` | `logStreams.delete` | delete:log_streams | Delete log stream    |       |
| GET    | `/log-streams/{id}` | `logStreams.get`    | read:log_streams   | Get log stream by ID |       |
| GET    | `/log-streams`      | `logStreams.list`   | read:log_streams   | Get log streams      |       |
| PATCH  | `/log-streams/{id}` | `logStreams.update` | update:log_streams | Update a log stream  |       |
