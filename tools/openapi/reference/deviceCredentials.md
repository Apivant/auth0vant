# deviceCredentials

3 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                       | SDK call                            | Scopes                                                            | Summary                               | Notes |
| ------ | -------------------------- | ----------------------------------- | ----------------------------------------------------------------- | ------------------------------------- | ----- |
| POST   | `/device-credentials`      | `deviceCredentials.createPublicKey` | create:current_user_device_credentials                            | Create a device public key credential |       |
| DELETE | `/device-credentials/{id}` | `deviceCredentials.delete`          | delete:device_credentials, delete:current_user_device_credentials | Delete a device credential            |       |
| GET    | `/device-credentials`      | `deviceCredentials.list`            | read:device_credentials                                           | Retrieve device credentials           |       |

## Enums

- `DeviceCredentialTypeEnum` (`type` parameter): `public_key`, `refresh_token`, `rotating_refresh_token`
