# Triggers

Narrower than a typical entity directory: this only covers trigger metadata and trigger-bindings
endpoints, named after the operation (`list-triggers.ts`, `list-trigger-bindings.ts`,
`update-trigger-bindings.ts`), each a near-literal mirror of its docs page:
https://auth0.com/docs/api/management/v2/actions

See `../clients/README.md` and `../AGENTS.md` for the directory's general conventions.

## What's different from a normal entity

- **This namespace itself isn't wired into `entityRegistry.ts`.** It's a thin API wrapper reused by
  two different, independent tenant-config consumers:
  `packages/tenant-config/src/reconcileTriggerBindings.ts`'s additive, invisible push-time
  reconciliation (bound purely off an action's own `supported_triggers`, never seen as a local
  file), and `packages/tenant-config/src/triggersEntity.ts`, which **is** wired into
  `entityRegistry.ts` as the `"triggers"` entity - one `tenants/<tenant>/triggers/<trigger-id>.json`
  file per trigger id, whose `bindings` array is the live, ordered binding list, editable and
  reorderable through a normal pull/push. See that file and the `triggers` section of
  `packages/tenant-config/README.md` for how the two relate.
- **`updateBindings` replaces the _entire_ bindings list for a trigger in one call** - there's no
  "add one binding" endpoint. A caller has to pass every binding it wants to keep, not just the one
  it's changing. `TriggerBindingRef`'s own comment (in `update-trigger-bindings.ts`) explains how an
  existing binding gets re-specified unchanged (by its own `binding_id`) without needing to resolve
  it by name or id.
- **The docs page is titled "Update Bindings" (implying PUT), but the real method is `PATCH`** -
  confirmed against the `auth0` npm package's own generated client
  (`node_modules/auth0/dist/cjs/management/api/resources/actions/resources/triggers/resources/bindings/client/Client.js`),
  not guessed from the docs URL - see `../AGENTS.md`'s porting note on verifying against actual
  current source.
- **No scope specific to bindings** - same as `actions/deploy-action.ts`, Auth0's RBAC has no
  dedicated scope for these two calls, so `read:actions`/`update:actions` (list/update
  respectively) are inferred, not verified against a live call.

## Endpoints

- `list-triggers.ts` - `GET /actions/triggers` (single, unpaginated call - every trigger type the
  Management API currently supports, with its `binding_policy`)
- `list-trigger-bindings.ts` - `GET /actions/triggers/:triggerId/bindings` (single page;
  `index.ts`'s `listBindings()` walks every page, same `paginateAll` convention as `actions/index.ts`)
- `update-trigger-bindings.ts` - `PATCH /actions/triggers/:triggerId/bindings`
