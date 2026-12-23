# anomaly

2 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                       | SDK call                   | Scopes                | Summary                           | Notes |
| ------ | -------------------------- | -------------------------- | --------------------- | --------------------------------- | ----- |
| GET    | `/anomaly/blocks/ips/{id}` | `anomaly.blocks.checkIp`   | read:anomaly_blocks   | Check if an IP address is blocked |       |
| DELETE | `/anomaly/blocks/ips/{id}` | `anomaly.blocks.unblockIp` | delete:anomaly_blocks | Remove the blocked IP address     |       |
