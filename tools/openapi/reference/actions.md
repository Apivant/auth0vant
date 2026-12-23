# actions

24 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                               | SDK call                               | Scopes         | Summary                                          | Notes |
| ------ | -------------------------------------------------- | -------------------------------------- | -------------- | ------------------------------------------------ | ----- |
| POST   | `/actions/actions`                                 | `actions.create`                       | create:actions | Create an action                                 |       |
| DELETE | `/actions/actions/{id}`                            | `actions.delete`                       | delete:actions | Delete an action                                 |       |
| POST   | `/actions/actions/{id}/deploy`                     | `actions.deploy`                       | create:actions | Deploy an action                                 |       |
| GET    | `/actions/executions/{id}`                         | `actions.executions.get`               | read:actions   | Get an execution                                 |       |
| GET    | `/actions/actions/{id}`                            | `actions.get`                          | read:actions   | Get an action                                    |       |
| GET    | `/actions/actions`                                 | `actions.list`                         | read:actions   | Get actions                                      |       |
| POST   | `/actions/modules`                                 | `actions.modules.create`               | create:actions | Create a new Actions Module                      |       |
| DELETE | `/actions/modules/{id}`                            | `actions.modules.delete`               | delete:actions | Delete a specific Actions Module by ID           |       |
| GET    | `/actions/modules/{id}`                            | `actions.modules.get`                  | read:actions   | Get a specific Actions Module by ID              |       |
| GET    | `/actions/modules`                                 | `actions.modules.list`                 | read:actions   | List Actions Modules                             |       |
| GET    | `/actions/modules/{id}/actions`                    | `actions.modules.listActions`          | read:actions   | List all actions using an Actions Module         |       |
| POST   | `/actions/modules/{id}/rollback`                   | `actions.modules.rollback`             | update:actions | Rollback an Actions Module to a previous version |       |
| PATCH  | `/actions/modules/{id}`                            | `actions.modules.update`               | update:actions | Update a specific Actions Module                 |       |
| POST   | `/actions/modules/{id}/versions`                   | `actions.modules.versions.create`      | update:actions | Create a new version of an Actions Module        |       |
| GET    | `/actions/modules/{id}/versions/{versionId}`       | `actions.modules.versions.get`         | read:actions   | Get a specific version of an Actions Module      |       |
| GET    | `/actions/modules/{id}/versions`                   | `actions.modules.versions.list`        | read:actions   | List all versions of an Actions Module           |       |
| POST   | `/actions/actions/{id}/test`                       | `actions.test`                         | create:actions | Test an Action                                   |       |
| GET    | `/actions/triggers/{triggerId}/bindings`           | `actions.triggers.bindings.list`       | read:actions   | Get trigger bindings                             |       |
| PATCH  | `/actions/triggers/{triggerId}/bindings`           | `actions.triggers.bindings.updateMany` | update:actions | Update trigger bindings                          |       |
| GET    | `/actions/triggers`                                | `actions.triggers.list`                | read:actions   | Get triggers                                     |       |
| PATCH  | `/actions/actions/{id}`                            | `actions.update`                       | update:actions | Update an action                                 |       |
| POST   | `/actions/actions/{actionId}/versions/{id}/deploy` | `actions.versions.deploy`              | create:actions | Roll back to a previous action version           |       |
| GET    | `/actions/actions/{actionId}/versions/{id}`        | `actions.versions.get`                 | read:actions   | Get a specific version of an action              |       |
| GET    | `/actions/actions/{actionId}/versions`             | `actions.versions.list`                | read:actions   | Get an action's versions                         |       |

## Enums

- `ActionTriggerTypeEnum` (`triggerId` parameter): `post-login`, `credentials-exchange`, `pre-user-registration`, `post-user-registration`, `post-change-password`, `send-phone-message`, `custom-phone-provider`, `custom-email-provider`, `password-reset-post-challenge`, `custom-token-exchange`, `event-stream`, `password-hash-migration`, `login-post-identifier`, `signup-post-identifier`, `post-credential-validation`
