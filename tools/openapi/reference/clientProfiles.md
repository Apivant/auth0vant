# clientProfiles

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                    | SDK call                | Scopes                 | Summary                 | Notes |
| ------ | ----------------------- | ----------------------- | ---------------------- | ----------------------- | ----- |
| POST   | `/client-profiles`      | `clientProfiles.create` | create:client_profiles | Create a client profile |       |
| DELETE | `/client-profiles/{id}` | `clientProfiles.delete` | delete:client_profiles | Delete a client profile |       |
| GET    | `/client-profiles/{id}` | `clientProfiles.get`    | read:client_profiles   | Get a client profile    |       |
| GET    | `/client-profiles`      | `clientProfiles.list`   | read:client_profiles   | List client profiles    |       |
| PATCH  | `/client-profiles/{id}` | `clientProfiles.update` | update:client_profiles | Update a client profile |       |
