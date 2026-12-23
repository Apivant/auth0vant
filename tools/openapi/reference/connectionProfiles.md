# connectionProfiles

7 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                  | SDK call                           | Scopes                     | Summary                          | Notes |
| ------ | ------------------------------------- | ---------------------------------- | -------------------------- | -------------------------------- | ----- |
| POST   | `/connection-profiles`                | `connectionProfiles.create`        | create:connection_profiles | Create a connection profile      |       |
| DELETE | `/connection-profiles/{id}`           | `connectionProfiles.delete`        | delete:connection_profiles | Delete Connection Profile        |       |
| GET    | `/connection-profiles/{id}`           | `connectionProfiles.get`           | read:connection_profiles   | Get Connection Profile           |       |
| GET    | `/connection-profiles/templates/{id}` | `connectionProfiles.getTemplate`   | read:connection_profiles   | Get Connection Profile Template  |       |
| GET    | `/connection-profiles`                | `connectionProfiles.list`          | read:connection_profiles   | Get Connection Profiles          |       |
| GET    | `/connection-profiles/templates`      | `connectionProfiles.listTemplates` | read:connection_profiles   | Get Connection Profile Templates |       |
| PATCH  | `/connection-profiles/{id}`           | `connectionProfiles.update`        | update:connection_profiles | Modify a Connection Profile      |       |
