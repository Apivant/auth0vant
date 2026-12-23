# portals

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path            | SDK call         | Scopes         | Summary              | Notes |
| ------ | --------------- | ---------------- | -------------- | -------------------- | ----- |
| POST   | `/portals`      | `portals.create` | create:portals | Create a portal      |       |
| DELETE | `/portals/{id}` | `portals.delete` | delete:portals | Delete a portal      |       |
| GET    | `/portals/{id}` | `portals.get`    | read:portals   | Get a portal         |       |
| GET    | `/portals`      | `portals.list`   | read:portals   | Retrieve all portals |       |
| PATCH  | `/portals/{id}` | `portals.update` | update:portals | Update a portal      |       |
