# flows

13 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                         | SDK call                         | Scopes                         | Summary                         | Notes |
| ------ | -------------------------------------------- | -------------------------------- | ------------------------------ | ------------------------------- | ----- |
| POST   | `/flows`                                     | `flows.create`                   | create:flows                   | Create a flow                   |       |
| DELETE | `/flows/{id}`                                | `flows.delete`                   | delete:flows                   | Delete a flow                   |       |
| DELETE | `/flows/{flow_id}/executions/{execution_id}` | `flows.executions.delete`        | delete:flows_executions        | Delete a flow execution         |       |
| GET    | `/flows/{flow_id}/executions/{execution_id}` | `flows.executions.get`           | read:flows_executions          | Get a flow execution            |       |
| GET    | `/flows/{flow_id}/executions`                | `flows.executions.list`          | read:flows_executions          | Get flow executions             |       |
| GET    | `/flows/{id}`                                | `flows.get`                      | read:flows                     | Get a flow                      |       |
| GET    | `/flows`                                     | `flows.list`                     | read:flows                     | Get flows                       |       |
| PATCH  | `/flows/{id}`                                | `flows.update`                   | update:flows                   | Update a flow                   |       |
| POST   | `/flows/vault/connections`                   | `flows.vault.connections.create` | create:flows_vault_connections | Create a Flows Vault connection |       |
| DELETE | `/flows/vault/connections/{id}`              | `flows.vault.connections.delete` | delete:flows_vault_connections | Delete a Flows Vault connection |       |
| GET    | `/flows/vault/connections/{id}`              | `flows.vault.connections.get`    | read:flows_vault_connections   | Get a Flows Vault connection    |       |
| GET    | `/flows/vault/connections`                   | `flows.vault.connections.list`   | read:flows_vault_connections   | Get Flows Vault connection list |       |
| PATCH  | `/flows/vault/connections/{id}`              | `flows.vault.connections.update` | update:flows_vault_connections | Update a Flows Vault connection |       |
