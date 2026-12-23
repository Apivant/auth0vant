# networkAcls

6 operations. Regenerate with `npm run openapi:update` (see
`agents/skills/update-auth0-openapi-schema.md`). Full detail (descriptions, request/response
schema refs) is in `operations.json`, keyed by `operationId`.

| Method | Path                 | SDK call             | Scopes              | Summary                                               | Notes |
| ------ | -------------------- | -------------------- | ------------------- | ----------------------------------------------------- | ----- |
| POST   | `/network-acls`      | `networkAcls.create` | create:network_acls | Create Access Control List                            |       |
| DELETE | `/network-acls/{id}` | `networkAcls.delete` | delete:network_acls | Delete Access Control List                            |       |
| GET    | `/network-acls/{id}` | `networkAcls.get`    | read:network_acls   | Get a specific access control list entry for a tenant |       |
| GET    | `/network-acls`      | `networkAcls.list`   | read:network_acls   | Get all access control list entries for a tenant      |       |
| PUT    | `/network-acls/{id}` | `networkAcls.set`    | update:network_acls | Update Access Control List                            |       |
| PATCH  | `/network-acls/{id}` | `networkAcls.update` | update:network_acls | Partial Update for an Access Control List             |       |
