# connections

32 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path | SDK call | Scopes | Summary | Notes |
|---|---|---|---|---|---|
| GET | `/connections/{id}/status` | `connections.checkStatus` | read:connections | Check connection status |  |
| GET | `/connections/{id}/clients` | `connections.clients.get` | read:connections | Get enabled clients for a connection |  |
| PATCH | `/connections/{id}/clients` | `connections.clients.update` | update:connections | Update enabled clients for a connection |  |
| POST | `/connections` | `connections.create` | create:connections | Create a connection |  |
| DELETE | `/connections/{id}` | `connections.delete` | delete:connections | Delete a connection |  |
| POST | `/connections/{id}/directory-provisioning/synchronized-groups` | `connections.directoryProvisioning.addSynchronizedGroupSelections` | update:directory_provisionings | Add synchronized group selections to a directory provisioning configuration |  |
| POST | `/connections/{id}/directory-provisioning` | `connections.directoryProvisioning.create` | create:directory_provisionings | Create a directory provisioning configuration |  |
| DELETE | `/connections/{id}/directory-provisioning` | `connections.directoryProvisioning.delete` | delete:directory_provisionings | Delete a directory provisioning configuration |  |
| DELETE | `/connections/{id}/directory-provisioning/synchronized-groups` | `connections.directoryProvisioning.deleteSynchronizedGroupSelections` | update:directory_provisionings | Delete synchronized group selections for a directory provisioning configuration |  |
| GET | `/connections/{id}/directory-provisioning` | `connections.directoryProvisioning.get` | read:directory_provisionings | Get a directory provisioning configuration |  |
| GET | `/connections/{id}/directory-provisioning/default-mapping` | `connections.directoryProvisioning.getDefaultMapping` | read:directory_provisionings | Get a connection's default directory provisioning attribute mapping |  |
| GET | `/connections-directory-provisionings` | `connections.directoryProvisioning.list` | read:directory_provisionings | Get a list of directory provisioning configurations |  |
| GET | `/connections/{id}/directory-provisioning/synchronized-groups` | `connections.directoryProvisioning.listSynchronizedGroups` | read:directory_provisionings | Get synchronized groups for a directory provisioning configuration |  |
| PUT | `/connections/{id}/directory-provisioning/synchronized-groups` | `connections.directoryProvisioning.set` | update:directory_provisionings | Create or replace synchronized group selections for a directory provisioning configuration |  |
| POST | `/connections/{id}/directory-provisioning/synchronizations` | `connections.directoryProvisioning.synchronizations.create` | create:directory_provisionings | Request an on-demand synchronization of the directory |  |
| PATCH | `/connections/{id}/directory-provisioning` | `connections.directoryProvisioning.update` | update:directory_provisionings | Patch a directory provisioning configuration |  |
| GET | `/connections/{id}` | `connections.get` | read:connections | Get a connection |  |
| POST | `/connections/{id}/keys` | `connections.keys.create` | create:connections_keys | Create connection keys |  |
| GET | `/connections/{id}/keys` | `connections.keys.get` | read:connections_keys | Get connection keys |  |
| POST | `/connections/{id}/keys/rotate` | `connections.keys.rotate` | create:connections_keys, update:connections_keys | Rotate connection keys |  |
| GET | `/connections` | `connections.list` | read:connections | Get all connections |  |
| POST | `/connections/{id}/scim-configuration` | `connections.scimConfiguration.create` | create:scim_config | Create a SCIM configuration |  |
| DELETE | `/connections/{id}/scim-configuration` | `connections.scimConfiguration.delete` | delete:scim_config | Delete a connection's SCIM configuration |  |
| GET | `/connections/{id}/scim-configuration` | `connections.scimConfiguration.get` | read:scim_config | Get a connection's SCIM configuration |  |
| GET | `/connections/{id}/scim-configuration/default-mapping` | `connections.scimConfiguration.getDefaultMapping` | read:scim_config | Get a connection's default SCIM mapping |  |
| GET | `/connections-scim-configurations` | `connections.scimConfiguration.list` | read:scim_config | Get a list of SCIM configurations |  |
| POST | `/connections/{id}/scim-configuration/tokens` | `connections.scimConfiguration.tokens.create` | create:scim_token | Create a SCIM Token |  |
| DELETE | `/connections/{id}/scim-configuration/tokens/{tokenId}` | `connections.scimConfiguration.tokens.delete` | delete:scim_token | Delete a connection's SCIM token |  |
| GET | `/connections/{id}/scim-configuration/tokens` | `connections.scimConfiguration.tokens.get` | read:scim_token | Get a connection's SCIM tokens |  |
| PATCH | `/connections/{id}/scim-configuration` | `connections.scimConfiguration.update` | update:scim_config | Patch a connection's SCIM configuration |  |
| PATCH | `/connections/{id}` | `connections.update` | update:connections | Update a connection |  |
| DELETE | `/connections/{id}/users` | `connections.users.deleteByEmail` | delete:users | Delete a connection user |  |
