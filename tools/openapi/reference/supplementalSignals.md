# supplementalSignals

2 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                    | SDK call                    | Scopes                   | Summary                                                    | Notes |
| ------ | ----------------------- | --------------------------- | ------------------------ | ---------------------------------------------------------- | ----- |
| GET    | `/supplemental-signals` | `supplementalSignals.get`   | read:attack_protection   | Get the supplemental signals configuration for a tenant    |       |
| PATCH  | `/supplemental-signals` | `supplementalSignals.patch` | update:attack_protection | Update the supplemental signals configuration for a tenant |       |
