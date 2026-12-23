# rateLimitPolicies

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                        | SDK call                   | Scopes                     | Summary                    | Notes |
| ------ | --------------------------- | -------------------------- | -------------------------- | -------------------------- | ----- |
| POST   | `/rate-limit-policies`      | `rateLimitPolicies.create` | create:rate_limit_policies | Create a rate limit policy |       |
| DELETE | `/rate-limit-policies/{id}` | `rateLimitPolicies.delete` | delete:rate_limit_policies | Delete a rate limit policy |       |
| GET    | `/rate-limit-policies/{id}` | `rateLimitPolicies.get`    | read:rate_limit_policies   | Get a rate limit policy    |       |
| GET    | `/rate-limit-policies`      | `rateLimitPolicies.list`   | read:rate_limit_policies   | Get rate limit policies    |       |
| PATCH  | `/rate-limit-policies/{id}` | `rateLimitPolicies.update` | update:rate_limit_policies | Update a rate limit policy |       |

## Enums

- `RateLimitPolicyConsumerEnum` (`consumer` parameter): `client`
- `RateLimitPolicyResourceEnum` (`resource` parameter): `oauth_authentication_api`
