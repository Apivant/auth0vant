# events

1 operation. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path      | SDK call           | Scopes      | Summary                                          | Notes |
| ------ | --------- | ------------------ | ----------- | ------------------------------------------------ | ----- |
| GET    | `/events` | `events.subscribe` | read:events | Subscribe to events via Server-Sent Events (SSE) |       |
