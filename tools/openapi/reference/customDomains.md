# customDomains

9 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                          | SDK call                   | Scopes                | Summary                                         | Notes |
| ------ | ----------------------------- | -------------------------- | --------------------- | ----------------------------------------------- | ----- |
| POST   | `/custom-domains`             | `customDomains.create`     | create:custom_domains | Configure a new custom domain                   |       |
| DELETE | `/custom-domains/{id}`        | `customDomains.delete`     | delete:custom_domains | Delete custom domain configuration              |       |
| GET    | `/custom-domains/{id}`        | `customDomains.get`        | read:custom_domains   | Get custom domain configuration                 |       |
| GET    | `/custom-domains/default`     | `customDomains.getDefault` | read:custom_domains   | Get the default domain                          |       |
| GET    | `/custom-domains`             | `customDomains.list`       | read:custom_domains   | Get custom domains configurations               |       |
| PATCH  | `/custom-domains/default`     | `customDomains.setDefault` | update:custom_domains | Update the default custom domain for the tenant |       |
| POST   | `/custom-domains/{id}/test`   | `customDomains.test`       | read:custom_domains   | Test a custom domain                            |       |
| PATCH  | `/custom-domains/{id}`        | `customDomains.update`     | update:custom_domains | Update custom domain configuration              |       |
| POST   | `/custom-domains/{id}/verify` | `customDomains.verify`     | create:custom_domains | Verify a custom domain                          |       |
