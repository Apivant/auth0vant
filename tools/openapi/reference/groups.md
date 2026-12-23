# groups

7 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                   | SDK call              | Scopes             | Summary                   | Notes |
| ------ | ---------------------- | --------------------- | ------------------ | ------------------------- | ----- |
| DELETE | `/groups/{id}`         | `groups.delete`       | delete:groups      | Delete a Group            |       |
| GET    | `/groups/{id}`         | `groups.get`          | read:groups        | Get a Group               |       |
| GET    | `/groups`              | `groups.list`         | read:groups        | Get all Groups            |       |
| GET    | `/groups/{id}/members` | `groups.members.get`  | read:group_members | Get Group Members         |       |
| POST   | `/groups/{id}/roles`   | `groups.roles.create` | create:group_roles | Assign roles to a group   |       |
| DELETE | `/groups/{id}/roles`   | `groups.roles.delete` | delete:group_roles | Remove roles from a group |       |
| GET    | `/groups/{id}/roles`   | `groups.roles.list`   | read:group_roles   | Get a group's roles       |       |
