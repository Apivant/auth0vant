# userAttributeProfiles

7 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                      | SDK call                              | Scopes                         | Summary                              | Notes |
| ------ | ----------------------------------------- | ------------------------------------- | ------------------------------ | ------------------------------------ | ----- |
| POST   | `/user-attribute-profiles`                | `userAttributeProfiles.create`        | create:user_attribute_profiles | Post User Attribute Profile          |       |
| DELETE | `/user-attribute-profiles/{id}`           | `userAttributeProfiles.delete`        | delete:user_attribute_profiles | Delete User Attribute Profile        |       |
| GET    | `/user-attribute-profiles/{id}`           | `userAttributeProfiles.get`           | read:user_attribute_profiles   | Get User Attribute Profile           |       |
| GET    | `/user-attribute-profiles/templates/{id}` | `userAttributeProfiles.getTemplate`   | read:user_attribute_profiles   | Get User Attribute Profile Template  |       |
| GET    | `/user-attribute-profiles`                | `userAttributeProfiles.list`          | read:user_attribute_profiles   | Get User Attribute Profiles          |       |
| GET    | `/user-attribute-profiles/templates`      | `userAttributeProfiles.listTemplates` | read:user_attribute_profiles   | Get User Attribute Profile Templates |       |
| PATCH  | `/user-attribute-profiles/{id}`           | `userAttributeProfiles.update`        | update:user_attribute_profiles | Modify a user attribute profile      |       |
