# riskAssessments

4 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                    | SDK call                                    | Scopes                   | Summary                         | Notes |
| ------ | --------------------------------------- | ------------------------------------------- | ------------------------ | ------------------------------- | ----- |
| GET    | `/risk-assessments/settings`            | `riskAssessments.settings.get`              | read:attack_protection   | Get risk assessment settings    |       |
| GET    | `/risk-assessments/settings/new-device` | `riskAssessments.settings.newDevice.get`    | read:attack_protection   | Get new device assessor         |       |
| PATCH  | `/risk-assessments/settings/new-device` | `riskAssessments.settings.newDevice.update` | update:attack_protection | Update new device assessor      |       |
| PATCH  | `/risk-assessments/settings`            | `riskAssessments.settings.update`           | update:attack_protection | Update risk assessment settings |       |
