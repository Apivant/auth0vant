# Actions

One file per Management API endpoint, named after the operation (`get-action.ts`,
`list-actions.ts`, ...), each a near-literal mirror of its docs page:
https://auth0.com/docs/api/management/v2/actions

See `../clients/README.md` and `../AGENTS.md` for the directory's general conventions, and
`../actions-modules/README.md` for the sibling entity this one most closely mirrors - draft vs.
deployed version is the same split here as draft vs. published version there, down to `create`
supporting a deploy-at-creation flag that `update` doesn't.

## What's different from a normal collection resource like clients

- **Draft vs. deployed version is a real split.** `get`/`list` return the action's current
  _draft_ (`code`, `dependencies`, `secrets`, `runtime`, plus `all_changes_deployed` describing
  whether the draft matches what's actually deployed). Deploying a draft as a new immutable
  version is a separate call - `deploy-action.ts`, `POST /actions/actions/:id/deploy` - wired up
  as `deploy()` in `index.ts`. `create-action.ts` can skip the extra call via its own `deploy: true`
  flag; `update-action.ts` has no equivalent, so an update to an already-bound action needs an
  explicit `deploy()` afterward to actually take effect.
- **`deploy()` waits for the build to finish.** A deploy called right after create/update can hit
  Auth0 while the action's code is still being built - the API rejects it with a "must be in the
  'built' state" error until the build completes. `deploy()` retries on that specific error every
  2s for up to 2 minutes (`DEPLOY_RETRY_DELAY_MS`/`DEPLOY_MAX_RETRIES`) before giving up, mirroring
  `auth0-deploy-cli`'s own `ActionHandler.deployAction` wait loop.
- **`all_changes_deployed` is also the push-side deploy trigger, same as actions-modules'
  `all_changes_published`.** `packages/tenant-config`'s `entityRegistry.ts` calls `deploy()` on
  push/import whenever a local record's `all_changes_deployed` is `true` - reusing the real,
  read-only field the API already returns rather than inventing a separate local-only flag, so a
  pulled/pushed file's shape never diverges from what a plain `pull` produces. `create-action.ts`/
  `update-action.ts` already strip it on write (it's genuinely read-only), so it's never sent back
  as a literal field - only `deploy()`'s own dedicated call acts on it. Because `update()`'s own
  response is a pre-deploy snapshot, `packages/tenant-config/src/pushEntity.ts`'s
  `settleAfterPublish` re-fetches via `get()` after calling `deploy()` - success or failure - so
  what lands in local config is the real current state (`status`, `all_changes_deployed`), not a
  stale or invented one; see that file for the full reasoning, including what happens when a
  deploy fails or times out.
- **No live secret to strip on read**, same as actions-modules - `secrets` only ever returns
  `{ name, updated_at }` (confirmed by a real pulled action, 2026-11-24). `exportFields.ts` strips
  both `current_version` and `deployed_version` (each a full duplicate of the currently
  deployed/built version's code plus build metadata, redundant with the draft's own top-level
  fields). Which of the two names the live API actually returns isn't pinned down: a pulled action
  on 2026-11-24 came back with `current_version`; the same action pulled again on 2026-12-03 came
  back with `deployed_version` instead. Stripping only the field seen in one sample broke the next
  pull, so both are excluded now - see `../AGENTS.md`'s "Read-path field handling" on why a single
  live call isn't enough to trust a field list.
- **`list()`'s response is always the `{ actions, total, page, per_page }` envelope** - `index.ts`
  unwraps `.actions` from each page itself before handing items to `paginateAll`.
- **`modules`** references an actions-module by name, version number, and (on the wire only) the
  module's own id plus that version's id - this layer passes the array through as-is on write
  (create/update accept it verbatim), but a local config file only ever carries
  `module_name`/`module_version_number`: `exportFields.ts`'s `stripActionModuleReferenceIds`
  strips `module_id`/`module_version_id` back out of every get/list/create/update response before
  it reaches local disk, since both are tenant-specific and resolved fresh, live, right before
  every push/import instead. Resolving a module reference (including when
  `module_version_number` is omitted locally), and reconciling it after a module republish, is
  cross-entity push-orchestration logic that belongs in `packages/tenant-config`, not here (see
  `../actions-modules/README.md`'s "Version reconciliation" section).
- **`code` is a single string field here too** - unlike local config on disk (which keeps it as its
  own sidecar `.js` file next to `metadata.json`, optionally noted by a `code` property pointing at
  it - the property isn't required, since the sidecar's location is derivable on its own), this
  layer always deals in the real inline source, same as actions-modules. The sidecar-file split is
  `packages/tenant-config`'s concern (see `localEntityFiles.ts`'s `codeField` support), not this
  layer's.

## Endpoints

- `get-action.ts` - `GET /actions/actions/:id`
- `list-actions.ts` - `GET /actions/actions` (single page; `index.ts`'s `list()` walks every page
  and unwraps the envelope)
- `create-action.ts` - `POST /actions/actions`
- `update-action.ts` - `PATCH /actions/actions/:id`
- `delete-action.ts` - `DELETE /actions/actions/:id` (`force` query param to unbind-and-delete)
- `deploy-action.ts` - `POST /actions/actions/:id/deploy`

## Not yet built

Trigger bindings are partially built - see `../triggers/README.md`: it covers listing/updating a
trigger's bindings (what `packages/tenant-config/src/reconcileTriggerBindings.ts` needs to keep a
deployed action bound to its triggers on push), but not trigger metadata itself
(`GET /actions/triggers`, the list of valid trigger types) - not needed yet.
