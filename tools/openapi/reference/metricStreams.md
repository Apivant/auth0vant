# metricStreams

5 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                   | SDK call               | Scopes               | Summary                   | Notes |
| ------ | ---------------------- | ---------------------- | -------------------- | ------------------------- | ----- |
| POST   | `/metric-streams`      | `metricStreams.create` | create:event_streams | Create a metric stream    |       |
| DELETE | `/metric-streams/{id}` | `metricStreams.delete` | delete:event_streams | Delete a metric stream    |       |
| GET    | `/metric-streams/{id}` | `metricStreams.get`    | read:event_streams   | Get a metric stream by ID |       |
| GET    | `/metric-streams`      | `metricStreams.list`   | read:event_streams   | Get metric streams        |       |
| PATCH  | `/metric-streams/{id}` | `metricStreams.update` | update:event_streams | Update a metric stream    |       |
