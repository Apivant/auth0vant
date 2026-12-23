# resourceServers

6 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                       | SDK call                 | Scopes                  | Summary                  | Notes |
| ------ | -------------------------- | ------------------------ | ----------------------- | ------------------------ | ----- |
| POST   | `/resource-servers`        | `resourceServers.create` | create:resource_servers | Create a resource server |       |
| DELETE | `/resource-servers/{id}`   | `resourceServers.delete` | delete:resource_servers | Delete a resource server |       |
| GET    | `/resource-servers/{id}`   | `resourceServers.get`    | read:resource_servers   | Get a resource server    |       |
| GET    | `/resource-servers`        | `resourceServers.list`   | read:resource_servers   | Get resource servers     |       |
| GET    | `/resource-servers/search` | `resourceServers.search` | read:resource_servers   | Search resource servers  |       |
| PATCH  | `/resource-servers/{id}`   | `resourceServers.update` | update:resource_servers | Update a resource server |       |

## Enums

- `ResourceServerSortFieldEnum` (`sort` parameter): `identifier`, `name`, `updated_at`
- `SearchParserEnum` (`parser` parameter): `scim`, `lucene`
