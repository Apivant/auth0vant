import type { ManagementApiClient } from "../api-client.js";
import { paginateAllCheckpoint } from "../pagination.js";
import type { CheckpointPage } from "../pagination.js";
import { buildGetEventStreamRequest } from "./get-event-stream.js";
import { buildListEventStreamsRequest } from "./list-event-streams.js";
import type { ListEventStreamsParams } from "./list-event-streams.js";
import { buildCreateEventStreamRequest } from "./create-event-stream.js";
import type { CreateEventStreamParams } from "./create-event-stream.js";
import { buildUpdateEventStreamRequest } from "./update-event-stream.js";
import type { UpdateEventStreamParams } from "./update-event-stream.js";
import { buildDeleteEventStreamRequest } from "./delete-event-stream.js";
import type { EventStream } from "./types.js";

export { buildGetEventStreamRequest } from "./get-event-stream.js";
export { buildListEventStreamsRequest } from "./list-event-streams.js";
export type { ListEventStreamsParams } from "./list-event-streams.js";
export { buildCreateEventStreamRequest } from "./create-event-stream.js";
export type { CreateEventStreamParams } from "./create-event-stream.js";
export { buildUpdateEventStreamRequest } from "./update-event-stream.js";
export type { UpdateEventStreamParams } from "./update-event-stream.js";
export { buildDeleteEventStreamRequest } from "./delete-event-stream.js";
export type { EventStream } from "./types.js";

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

// list() always fetches every event stream, so `from` (the pagination cursor) isn't a meaningful
// caller input - it's managed internally by paginateAllCheckpoint, same as client-grants' own
// ListAllClientGrantsParams.
export type ListAllEventStreamsParams = Omit<ListEventStreamsParams, "from">;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createEventStreamsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, scopes = defaultScopes) =>
      client.request<EventStream>(buildGetEventStreamRequest(id, scopes)),
    list: async (
      params?: ListAllEventStreamsParams,
      scopes = defaultScopes
    ): Promise<EventStream[]> =>
      paginateAllCheckpoint<EventStream>(
        async (pageParams): Promise<CheckpointPage<EventStream>> => {
          // Every page request here always includes `take`, which switches the API's own
          // response from a bare array to this `{ next?, eventStreams? }` envelope - same shape
          // as client-grants' own `{ next?, client_grants? }` (see list-event-streams.ts).
          const response = await client.request<{
            eventStreams?: EventStream[];
            next?: string;
          }>(buildListEventStreamsRequest({ ...params, ...pageParams }, scopes));
          return { items: response.eventStreams ?? [], next: response.next };
        },
        { take: params?.take ?? undefined }
      ),
    create: async (params: CreateEventStreamParams, scopes = defaultScopes) =>
      client.request<EventStream>(buildCreateEventStreamRequest(params, scopes)),
    update: async (id: string, params: UpdateEventStreamParams, scopes = defaultScopes) =>
      client.request<EventStream>(buildUpdateEventStreamRequest(id, params, scopes)),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteEventStreamRequest(id, scopes)),
  };
}
