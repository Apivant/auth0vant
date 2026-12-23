# eventStreams

10 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                                        | SDK call                               | Scopes                                    | Summary                                  | Notes |
| ------ | ------------------------------------------- | -------------------------------------- | ----------------------------------------- | ---------------------------------------- | ----- |
| POST   | `/event-streams`                            | `eventStreams.create`                  | create:event_streams                      | Create an event stream                   |       |
| DELETE | `/event-streams/{id}`                       | `eventStreams.delete`                  | delete:event_streams                      | Delete an event stream                   |       |
| GET    | `/event-streams/{id}/deliveries/{event_id}` | `eventStreams.deliveries.getHistory`   | read:event_deliveries                     | Get a specific event's delivery history  |       |
| GET    | `/event-streams/{id}/deliveries`            | `eventStreams.deliveries.list`         | read:event_streams, read:event_deliveries | Get this event stream's delivery history |       |
| GET    | `/event-streams/{id}`                       | `eventStreams.get`                     | read:event_streams                        | Get an event stream by ID                |       |
| GET    | `/event-streams`                            | `eventStreams.list`                    | read:event_streams                        | Get event streams                        |       |
| POST   | `/event-streams/{id}/redeliver`             | `eventStreams.redeliveries.create`     | update:event_deliveries                   | Redeliver failed events                  |       |
| POST   | `/event-streams/{id}/redeliver/{event_id}`  | `eventStreams.redeliveries.createById` | update:event_deliveries                   | Redeliver a single failed event by ID    |       |
| POST   | `/event-streams/{id}/test`                  | `eventStreams.test`                    | update:event_streams                      | Send a test event to an event stream     |       |
| PATCH  | `/event-streams/{id}`                       | `eventStreams.update`                  | update:event_streams                      | Update an event stream                   |       |
