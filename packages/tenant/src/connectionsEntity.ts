import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type { UpdateConnectionClientsParams } from "auth0vant/packages/core/src/management-api/connections/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// The API's own cap on how many client_id/status entries one PATCH /connections/{id}/clients
// call accepts - see update-connection-clients.ts's own comment.
const ENABLED_CLIENTS_PATCH_CHUNK_SIZE = 50;

function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

// A connection's real, authoritative enabled-clients list - never the plain `enabled_clients`
// field a get()/list() response carries, which is both deprecated and (confirmed against a real
// tenant, 2026-12-17) unreliable. Shared by getConnectionRecord's own merge and syncEnabledClients'
// "what's currently enabled" check.
async function fetchEnabledClientIds(
  api: Auth0ManagementApiClient,
  id: string
): Promise<string[]> {
  const clients = await api.connections.getEnabledClients(id);
  return clients.map((client) => client.client_id).sort();
}

// entity.get() for both "connections" and "database-connections" - the plain record plus its real
// enabled_clients, merged in from the dedicated endpoint. Always sets the field, even to `[]`, so
// a connection with nothing enabled still ends up with an explicit, correct empty list rather than
// whatever the deprecated field happened to carry (or omit).
export async function getConnectionRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  const [record, enabledClientIds] = await Promise.all([
    api.connections.get(id) as unknown as Promise<Record<string, unknown>>,
    fetchEnabledClientIds(api, id),
  ]);
  return { ...record, enabled_clients: enabledClientIds };
}

// entity.list() for both "connections" and "database-connections" (see entityRegistry.ts's own
// comment on why the one /connections resource is split into two local entities by strategy) -
// lists every connection matching `matchesStrategy`, then re-fetches each one individually via
// getConnectionRecord rather than trusting the bulk list response's own shape, which has no
// enabled_clients at all (see connections/README.md). Bounded to DEFAULT_CONCURRENCY_LIMIT at a
// time rather than firing one request pair per connection all at once.
export async function listConnectionsByStrategy(
  api: Auth0ManagementApiClient,
  matchesStrategy: (strategy: string | undefined) => boolean
): Promise<Record<string, unknown>[]> {
  const summaries = await api.connections.list();
  const matching = summaries.filter((connection) => matchesStrategy(connection.strategy));
  return mapWithConcurrency(matching, DEFAULT_CONCURRENCY_LIMIT, (connection) =>
    getConnectionRecord(api, String(connection.id))
  );
}

// Brings a connection's live enabled-clients state in line with `desiredClientIds` - computes the
// diff against what's actually enabled right now (never trusting local config alone, in case the
// tenant drifted since the last pull), then sends it as one or more PATCH calls, chunked to the
// API's own 50-entries-per-call limit and sent one at a time, not in parallel - these are writes to
// the same resource, and a connection's own diff is expected to be small in practice (needing more
// than 50 changes to one connection's enabled clients in a single push is the rare case this
// chunking exists for, not the common one). Returns the final, sorted list of what's now enabled.
export async function syncEnabledClients(
  api: Auth0ManagementApiClient,
  id: string,
  desiredClientIds: readonly string[]
): Promise<string[]> {
  const currentClientIds = new Set(await fetchEnabledClientIds(api, id));
  const desired = new Set(desiredClientIds);

  const diff: UpdateConnectionClientsParams = [
    ...[...desired]
      .filter((clientId) => !currentClientIds.has(clientId))
      .map((client_id) => ({ client_id, status: true })),
    ...[...currentClientIds]
      .filter((clientId) => !desired.has(clientId))
      .map((client_id) => ({ client_id, status: false })),
  ];

  for (const batch of chunk(diff, ENABLED_CLIENTS_PATCH_CHUNK_SIZE)) {
    await api.connections.updateEnabledClients(id, batch);
  }

  return [...desired].sort();
}

// entity.publishAfterWrite for both "connections" and "database-connections" - fires only when
// the local record actually specifies enabled_clients (an array, possibly empty - a deliberate
// "set it to nothing" is still a real instruction, not "leave it alone"); a local record with no
// enabled_clients field at all never touches the tenant's existing enabled-client state. Returns a
// small receipt object (truthy) when it ran, so pushEntity.ts's settleAfterPublish re-fetches the
// record via entity.get() afterward - which already merges the real post-sync state back in (see
// getConnectionRecord above), so this doesn't need to shape the written-to-disk record itself.
export async function publishEnabledClients(
  api: Auth0ManagementApiClient,
  id: string,
  record: Record<string, unknown>
): Promise<Record<string, unknown> | undefined> {
  if (!Array.isArray(record.enabled_clients)) return undefined;

  const desiredClientIds = record.enabled_clients.filter(
    (clientId): clientId is string => typeof clientId === "string"
  );
  const synced = await syncEnabledClients(api, id, desiredClientIds);
  return { enabled_clients: synced };
}
