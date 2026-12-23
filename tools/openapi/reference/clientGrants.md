# clientGrants

7 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                | SDK call                          | Scopes                          | Summary                                            | Notes |
| ------ | ----------------------------------- | --------------------------------- | ------------------------------- | -------------------------------------------------- | ----- |
| POST   | `/client-grants`                    | `clientGrants.create`             | create:client_grants            | Create client grant                                |       |
| DELETE | `/client-grants/{id}`               | `clientGrants.delete`             | delete:client_grants            | Delete client grant                                |       |
| GET    | `/client-grants/{id}`               | `clientGrants.get`                | read:client_grants              | Get client grant                                   |       |
| GET    | `/client-grants`                    | `clientGrants.list`               | read:client_grants              | Get client grants                                  |       |
| GET    | `/client-grants/{id}/organizations` | `clientGrants.organizations.list` | read:organization_client_grants | Get the organizations associated to a client grant |       |
| GET    | `/client-grants/search`             | `clientGrants.search`             | read:client_grants              | Search client grants                               |       |
| PATCH  | `/client-grants/{id}`               | `clientGrants.update`             | update:client_grants            | Update client grant                                |       |

## Enums

- `ClientGrantAllowAnyOrganizationEnum` (`allow_any_organization` parameter): `true`
- `ClientGrantDefaultForEnum` (`default_for` parameter): `third_party_clients`
- `ClientGrantSortFieldEnum` (`sort` parameter): `audience`, `updated_at`
- `ClientGrantSubjectTypeEnum` (`subject_type` parameter): `client`, `user`, `anonymous_user`
- `SearchParserEnum` (`parser` parameter): `scim`, `lucene`
