# clients

15 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                               | SDK call                      | Scopes                                                                                                     | Summary                                           | Notes |
| ------ | -------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ----- |
| GET    | `/clients/{id}/connections`                        | `clients.connections.get`     | read:connections, read:clients, read:client_summary                                                        | Get enabled connections for a client              |       |
| POST   | `/clients`                                         | `clients.create`              | create:clients                                                                                             | Create a client                                   |       |
| POST   | `/clients/{client_id}/credentials`                 | `clients.credentials.create`  | create:client_credentials                                                                                  | Create a client credential                        |       |
| DELETE | `/clients/{client_id}/credentials/{credential_id}` | `clients.credentials.delete`  | delete:client_credentials                                                                                  | Delete a client credential                        |       |
| GET    | `/clients/{client_id}/credentials/{credential_id}` | `clients.credentials.get`     | read:client_credentials                                                                                    | Get client credential details                     |       |
| GET    | `/clients/{client_id}/credentials`                 | `clients.credentials.list`    | read:client_credentials                                                                                    | Get client credentials                            |       |
| PATCH  | `/clients/{client_id}/credentials/{credential_id}` | `clients.credentials.update`  | update:client_credentials                                                                                  | Update a client credential                        |       |
| DELETE | `/clients/{id}`                                    | `clients.delete`              | delete:clients                                                                                             | Delete a client                                   |       |
| GET    | `/clients/{id}`                                    | `clients.get`                 | read:clients, read:client_keys, read:client_credentials, read:client_summary                               | Get client by ID                                  |       |
| GET    | `/clients`                                         | `clients.list`                | read:clients, read:client_keys, read:client_credentials, read:client_summary                               | Get clients                                       |       |
| POST   | `/clients/cimd/preview`                            | `clients.previewCimdMetadata` | read:clients                                                                                               | Preview and validate Client ID Metadata Document  |       |
| POST   | `/clients/cimd/register`                           | `clients.registerCimdClient`  | create:clients, update:clients                                                                             | Register or update a CIMD client via metadata URI |       |
| POST   | `/clients/{id}/rotate-secret`                      | `clients.rotateSecret`        | update:client_keys                                                                                         | Rotate a client secret                            |       |
| GET    | `/clients/search`                                  | `clients.search`              | read:clients, read:client_summary                                                                          | Search clients using SCIM or Lucene filter syntax |       |
| PATCH  | `/clients/{id}`                                    | `clients.update`              | update:clients, update:client_keys, update:client_credentials, update:client_token_vault_privileged_access | Update a client                                   |       |

## Enums

- `ClientSortFieldEnum` (`sort` parameter): `name`, `updated_at`
- `SearchParserEnum` (`parser` parameter): `scim`, `lucene`
