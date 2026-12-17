# demo token

Prints the management API token for a tenant.

## Usage

```bash
demo token [options]
```

| Flag              | Description                                            |
| ------------------ | ----------------------------------------------------- |
| `--tenant <name>` | Tenant directory name (skips interactive selection).   |

## Behavior

Works with a tenant of any type (`PULL`, `PUSH`, or `DELETE`) - unlike `push`, `watch`, and
`delete`, printing a token isn't itself a write, so there's no tenant-type restriction here.

Reuses the cached token in `tenants/<name>/.management-token.json` if it's still valid, otherwise
fetches a fresh one from the tenant and writes it to that same cache before printing it - the same
cache every other command (`pull`, `push`, `report`, etc.) reads and writes, so this never wastes a
fetch and never leaves a stale token behind for the next command to pick up.

Prints the bare token to stdout with no extra formatting, so it's safe to use directly:

```bash
curl -H "Authorization: Bearer $(demo token --tenant my-tenant)" \
  "https://my-tenant.us.auth0.com/api/v2/clients"
```
