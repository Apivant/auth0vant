# organizationTemplates

6 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                         | SDK call                                  | Scopes                        | Summary                                  | Notes |
| ------ | -------------------------------------------- | ----------------------------------------- | ----------------------------- | ---------------------------------------- | ----- |
| POST   | `/organization-templates`                    | `organizationTemplates.create`            | create:organization_templates | Create an organization template          |       |
| DELETE | `/organization-templates/{id}`               | `organizationTemplates.delete`            | delete:organization_templates | Delete an organization template          |       |
| GET    | `/organization-templates/{id}`               | `organizationTemplates.get`               | read:organization_templates   | Get organization template                |       |
| GET    | `/organization-templates`                    | `organizationTemplates.list`              | read:organization_templates   | Get organization templates               |       |
| GET    | `/organization-templates/{id}/organizations` | `organizationTemplates.listOrganizations` | read:organization_templates   | Get organizations assigned to a template |       |
| PATCH  | `/organization-templates/{id}`               | `organizationTemplates.update`            | update:organization_templates | Modify an organization template          |       |
