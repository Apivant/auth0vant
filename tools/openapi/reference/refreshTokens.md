# refreshTokens

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                     | SDK call               | Scopes                | Summary                | Notes |
| ------ | ------------------------ | ---------------------- | --------------------- | ---------------------- | ----- |
| DELETE | `/refresh-tokens/{id}`   | `refreshTokens.delete` | delete:refresh_tokens | Delete a refresh token |       |
| GET    | `/refresh-tokens/{id}`   | `refreshTokens.get`    | read:refresh_tokens   | Get a refresh token    |       |
| GET    | `/refresh-tokens`        | `refreshTokens.list`   | read:refresh_tokens   | Get refresh tokens     |       |
| POST   | `/refresh-tokens/revoke` | `refreshTokens.revoke` | delete:refresh_tokens | Revoke refresh tokens  |       |
| PATCH  | `/refresh-tokens/{id}`   | `refreshTokens.update` | update:refresh_tokens | Update a refresh token |       |
