# tokenExchangeProfiles

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                            | SDK call                       | Scopes                         | Summary                                   | Notes |
| ------ | ------------------------------- | ------------------------------ | ------------------------------ | ----------------------------------------- | ----- |
| POST   | `/token-exchange-profiles`      | `tokenExchangeProfiles.create` | create:token_exchange_profiles | Create a token exchange profile           |       |
| DELETE | `/token-exchange-profiles/{id}` | `tokenExchangeProfiles.delete` | delete:token_exchange_profiles | Delete a token exchange profile           |       |
| GET    | `/token-exchange-profiles/{id}` | `tokenExchangeProfiles.get`    | read:token_exchange_profiles   | Get a token exchange profile              |       |
| GET    | `/token-exchange-profiles`      | `tokenExchangeProfiles.list`   | read:token_exchange_profiles   | Get token exchange profiles               |       |
| PATCH  | `/token-exchange-profiles/{id}` | `tokenExchangeProfiles.update` | update:token_exchange_profiles | Update an existing token exchange profile |       |
