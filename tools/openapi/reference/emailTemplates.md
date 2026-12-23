# emailTemplates

4 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                              | SDK call                | Scopes                 | Summary                  | Notes |
| ------ | --------------------------------- | ----------------------- | ---------------------- | ------------------------ | ----- |
| POST   | `/email-templates`                | `emailTemplates.create` | create:email_templates | Create an email template |       |
| GET    | `/email-templates/{templateName}` | `emailTemplates.get`    | read:email_templates   | Get an email template    |       |
| PUT    | `/email-templates/{templateName}` | `emailTemplates.set`    | update:email_templates | Update an email template |       |
| PATCH  | `/email-templates/{templateName}` | `emailTemplates.update` | update:email_templates | Patch an email template  |       |

## Enums

- `EmailTemplateNameEnum` (`templateName` parameter): `verify_email`, `verify_email_by_code`, `auth_email_by_code`, `reset_email`, `reset_email_by_code`, `welcome_email`, `blocked_account`, `stolen_credentials`, `enrollment_email`, `mfa_oob_code`, `user_invitation`, `change_password`, `password_reset`, `async_approval`
