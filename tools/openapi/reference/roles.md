# roles

13 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                      | SDK call                   | Scopes                                    | Summary                           | Notes |
| ------ | ------------------------- | -------------------------- | ----------------------------------------- | --------------------------------- | ----- |
| POST   | `/roles`                  | `roles.create`             | create:roles                              | Create a role                     |       |
| DELETE | `/roles/{id}`             | `roles.delete`             | delete:roles                              | Delete a role                     |       |
| GET    | `/roles/{id}`             | `roles.get`                | read:roles                                | Get a role                        |       |
| POST   | `/roles/{id}/groups`      | `roles.groups.create`      | create:group_roles                        | Assign groups to a role           |       |
| DELETE | `/roles/{id}/groups`      | `roles.groups.delete`      | delete:group_roles                        | Remove groups from a role         |       |
| GET    | `/roles/{id}/groups`      | `roles.groups.get`         | read:group_roles                          | Get a role's groups               |       |
| GET    | `/roles`                  | `roles.list`               | read:roles                                | Get roles                         |       |
| POST   | `/roles/{id}/permissions` | `roles.permissions.add`    | update:roles                              | Associate permissions with a role |       |
| DELETE | `/roles/{id}/permissions` | `roles.permissions.delete` | update:roles                              | Remove permissions from a role    |       |
| GET    | `/roles/{id}/permissions` | `roles.permissions.list`   | read:roles                                | Get permissions granted by role   |       |
| PATCH  | `/roles/{id}`             | `roles.update`             | update:roles                              | Update a role                     |       |
| POST   | `/roles/{id}/users`       | `roles.users.assign`       | update:roles, create:role_members         | Assign users to a role            |       |
| GET    | `/roles/{id}/users`       | `roles.users.list`         | read:users, read:roles, read:role_members | Get a role's users                |       |

## Enums

- `RoleTypeEnum` (`type` parameter): `tenant`, `organization`
