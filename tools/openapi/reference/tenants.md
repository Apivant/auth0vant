# tenants

2 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                | SDK call                  | Scopes                 | Summary                | Notes |
| ------ | ------------------- | ------------------------- | ---------------------- | ---------------------- | ----- |
| GET    | `/tenants/settings` | `tenants.settings.get`    | read:tenant_settings   | Get tenant settings    |       |
| PATCH  | `/tenants/settings` | `tenants.settings.update` | update:tenant_settings | Update tenant settings |       |
