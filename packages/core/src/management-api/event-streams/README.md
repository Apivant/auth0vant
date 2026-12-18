# Event Streams

One file per Management API endpoint, named after the operation (`get-event-stream.ts`,
`list-event-streams.ts`, `create-event-stream.ts`, ...), each a near-literal mirror of its docs
page: https://auth0.com/docs/api/management/v2/event-streams

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to event streams.

## Scope

`get`/`list`/`create`/`update`/`delete` - the standard collection operations, identified by `id`.
The delivery/redelivery/test endpoints (`deliveries.list`, `deliveries.getHistory`,
`redeliveries.create`, `redeliveries.createById`, `test`) are operational, not config - left out,
same reasoning as actions' own `deploy`/`publishVersion` staying outside this layer's plain
get/list/create/update/delete shape.

## Checkpoint pagination, not offset

Same shape as client-grants (see `../client-grants/README.md`'s own "Checkpoint pagination"
section) - `from`/`take`, with the response switching from a bare array to
`{ eventStreams?: EventStream[], next?: string }` the moment `take` is present (confirmed against
the live OpenAPI reference's own `ListEventStreamsResponseContent`, not assumed from the request
params alone). `index.ts`'s `list()` walks every page via `paginateAllCheckpoint`.

## Three destination types, one entity

An event stream's `destination.type` is `webhook`, `eventbridge`, or `action` - all three are
supported here; which one a given local record has is just data, not something this module
branches on beyond what each write path's own type union allows (see below).

## Hand-authored write types, not the SDK's own

Every create/update param type here (`types.ts`) is hand-authored against the live OpenAPI
reference, not reused from the installed `auth0` SDK's generated types - two separate,
confirmed gaps in that SDK's current types ruled out reusing them as-is:

- **`Management.UpdateEventStreamRequestContent` doesn't exist.** `EventStreamsClient.update()`'s
  own signature references it by name, but it isn't exported anywhere in the installed SDK's
  `types.d.ts` - a real gap in the SDK's generated types, not something safe to import and hope
  compiles.
- **The webhook auth types are missing their own write-only secret field.** The SDK's
  `EventStreamWebhookBasicAuth`/`BearerAuth`/`CustomHeaderAuth` are each used for _both_ the
  create/update request body and the get/list response - one shared type, not a request/response
  pair - so none of them carry `password`/`token`/`header_value` (the response, naturally, never
  echoes a secret back). Confirmed against `auth0-deploy-cli`'s own `eventStreamDefaults`
  (`src/context/defaults.ts` in that repo), which masks exactly these three field names on export -
  the real API plainly accepts them on write, the SDK's generated types just don't model it.

`types.ts`'s own `EventStreamWebhookBasicAuthWrite`/`BearerAuthWrite`/`CustomHeaderAuthWrite` add
the missing secret field back in; everything else (the response side, and the non-webhook
destination shapes) still reuses the SDK's own types directly, since those don't have either gap.

## Masking the webhook secret

Unlike actions' `secrets[]` (a dedicated write-only array with its own `hasSecrets`/
`restoreSecretsValues` machinery in `packages/tenant-config`), a webhook destination's
`password`/`token`/`header_value` is just an ordinary string field one level into `destination`.
This project's existing `##NAME##` keyword-placeholder convention
(`packages/tenant-config/src/keywordPlaceholders.ts`) already walks a record's entire tree looking
for `##NAME##` strings, resolving them from the tenant's own `.env` right before every push/import
and re-masking them from whatever the API echoes back afterward - so a local record with
`"password": "##EVENT_STREAM_WEBHOOK_BASIC_AUTH_PASSWORD##"` already works with zero event-streams-
specific code. Naming the placeholder is left to whoever writes the local file (`generate`'s own
blank scaffold, a human editing it by hand, or a clone) - there's no fixed, required name the way
actions' `secrets[].value` is tied to a specific keyword.

## Only a webhook destination can be changed via update

`update-event-stream.ts` drops `destination` from the request body entirely unless its `type` is
`webhook` - so resending an `eventbridge` or `action` destination (which a local record for one of
these always still carries, even when only an unrelated field like `name` changed) never reaches
the API. The live OpenAPI reference's own `UpdateEventStreamRequestContent.destination` claims a
`oneOf` of `webhook`/`action` (no `eventbridge` at all), but a real push against a real tenant
(2026-12-18) showed the live API also rejects resending an unchanged `action` destination -
`"The stream details provided in the request are not valid."` - the same shape of gap as the two
already documented above (the published schema doesn't match the real server's behavior here), so
this treats destination updates as webhook-only, confirmed by that failure rather than by the docs.
Neither an EventBridge destination's AWS account/region nor an action's own `action_id` has
anything this endpoint could legitimately change anyway - both are set-once bindings, unlike
`webhook_endpoint`/`webhook_authorization`, which are genuinely meant to be edited after creation
(rotating a secret, changing the target URL).

## Actions tie-in

An `action` destination's `configuration.action_id` references a real Action, by id - this project
stores that id directly in local config (the same "raw id, no name resolution" precedent grants
already set for `client_id`/`audience` - see `../client-grants/README.md`'s own section on this;
full name-based cross-entity reference resolution for cases like this is a known, separately-
planned gap, `agents/plans/015 [pending] Generic cross-entity reference resolution for clone.md`).
In the other direction, Actions already support an `event-stream` trigger
(`generate/entity-handlers/actions.ts`'s own `BLANK_ACTION_TRIGGERS`) specifically for an Action
meant to be used as one of these destinations - pre-dates this module, confirmed working as-is.

## Endpoints

- `get-event-stream.ts` - `GET /event-streams/:id`
- `list-event-streams.ts` - `GET /event-streams` (single page; `index.ts`'s `list` walks every
  page via `paginateAllCheckpoint`)
- `create-event-stream.ts` - `POST /event-streams`
- `update-event-stream.ts` - `PATCH /event-streams/:id`
- `delete-event-stream.ts` - `DELETE /event-streams/:id`
