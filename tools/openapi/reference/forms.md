# forms

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path          | SDK call       | Scopes       | Summary       | Notes |
| ------ | ------------- | -------------- | ------------ | ------------- | ----- |
| POST   | `/forms`      | `forms.create` | create:forms | Create a form |       |
| DELETE | `/forms/{id}` | `forms.delete` | delete:forms | Delete a form |       |
| GET    | `/forms/{id}` | `forms.get`    | read:forms   | Get a form    |       |
| GET    | `/forms`      | `forms.list`   | read:forms   | Get forms     |       |
| PATCH  | `/forms/{id}` | `forms.update` | update:forms | Update a form |       |
