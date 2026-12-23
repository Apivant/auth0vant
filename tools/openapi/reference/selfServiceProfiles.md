# selfServiceProfiles

9 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                                        | SDK call                               | Scopes                                   | Summary                                                                            | Notes |
| ------ | ----------------------------------------------------------- | -------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- | ----- |
| POST   | `/self-service-profiles`                                    | `selfServiceProfiles.create`           | create:self_service_profiles             | Create a self-service profile                                                      |       |
| GET    | `/self-service-profiles/{id}/custom-text/{language}/{page}` | `selfServiceProfiles.customText.list`  | read:self_service_profile_custom_texts   | Get custom text for a self-service profile                                         |       |
| PUT    | `/self-service-profiles/{id}/custom-text/{language}/{page}` | `selfServiceProfiles.customText.set`   | update:self_service_profile_custom_texts | Set custom text for a self-service profile                                         |       |
| DELETE | `/self-service-profiles/{id}`                               | `selfServiceProfiles.delete`           | delete:self_service_profiles             | Delete a self-service profile by Id                                                |       |
| GET    | `/self-service-profiles/{id}`                               | `selfServiceProfiles.get`              | read:self_service_profiles               | Get a self-service profile by Id                                                   |       |
| GET    | `/self-service-profiles`                                    | `selfServiceProfiles.list`             | read:self_service_profiles               | Get self-service profiles                                                          |       |
| POST   | `/self-service-profiles/{id}/sso-ticket`                    | `selfServiceProfiles.ssoTicket.create` | create:sso_access_tickets                | Create an access ticket to initiate the Self-Service Enterprise Configuration flow |       |
| POST   | `/self-service-profiles/{profileId}/sso-ticket/{id}/revoke` | `selfServiceProfiles.ssoTicket.revoke` | delete:sso_access_tickets                | Revoke a Self-Service Enterprise Configuration access ticket                       |       |
| PATCH  | `/self-service-profiles/{id}`                               | `selfServiceProfiles.update`           | update:self_service_profiles             | Update a self-service profile                                                      |       |

## Enums

- `SelfServiceProfileCustomTextLanguageEnum` (`language` parameter): `en`
- `SelfServiceProfileCustomTextPageEnum` (`page` parameter): `get-started`
