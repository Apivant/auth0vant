# workloadIdentityIssuers

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                     | SDK call                         | Scopes                           | Summary                           | Notes |
| ------ | ---------------------------------------- | -------------------------------- | -------------------------------- | --------------------------------- | ----- |
| POST   | `/workload-identity-issuers`             | `workloadIdentityIssuers.create` | create:workload_identity_issuers | Create a workload identity issuer |       |
| DELETE | `/workload-identity-issuers/{issuer_id}` | `workloadIdentityIssuers.delete` | delete:workload_identity_issuers | Delete a workload identity issuer |       |
| GET    | `/workload-identity-issuers/{issuer_id}` | `workloadIdentityIssuers.get`    | read:workload_identity_issuers   | Get a workload identity issuer    |       |
| GET    | `/workload-identity-issuers`             | `workloadIdentityIssuers.list`   | read:workload_identity_issuers   | List workload identity issuers    |       |
| PATCH  | `/workload-identity-issuers/{issuer_id}` | `workloadIdentityIssuers.update` | update:workload_identity_issuers | Update a workload identity issuer |       |
