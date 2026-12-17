# Action Modules

Reusable, versioned code libraries that Actions reference by name + version number - distinct from
Actions themselves. One file per Management API endpoint, named after the operation
(`get-action-module.ts`, `list-action-modules.ts`, ...), each a near-literal mirror of its docs
page: https://auth0.com/docs/api/management/v2/actions

See `../clients/README.md` and `../AGENTS.md` for the directory's general conventions (request
builders, `index.ts`'s role, read/write-path field handling, scope checks, pagination, testing) -
this file only covers what's different here.

## What's different from a normal collection resource like clients

- **Draft vs. published version is a real split, not just local-file bookkeeping.** The raw API
  response for `get`/`list` carries the module's current _draft_ (`code`, `dependencies`,
  `secrets`) plus `all_changes_published`/`latest_version_number` describing the draft's
  relationship to what's actually published - `all_changes_published` is kept in local config,
  `latest_version_number` isn't (see `exportFields.ts` below). Publishing a draft as a new
  immutable version is a separate call - `publish-action-module-version.ts`,
  `POST /actions/modules/:id/versions` - wired up as `publishVersion()` in `index.ts`, with no
  equivalent in `clients/`. `create-action-module.ts` is the one exception: the create call itself
  supports a `publish: true` flag to publish the first version immediately, so a brand-new module
  doesn't need a separate `publishVersion()` call right after.
- **No live secret to strip on read.** `secrets` only ever returns `{ name, updated_at }` - the
  value is write-only, never echoed back - so unlike `clients/exportFields.ts`, there's nothing
  secret-shaped to exclude. `exportFields.ts` here strips `latest_version` (a full duplicate of
  the published version's code/dependencies/secrets, redundant with the draft's own top-level
  fields) and `latest_version_number` (the currently-published version number - excluded from
  local config since it changes on every publish regardless of whether the record's own content
  did; confirmed with the user, 2026-11-23). This hasn't been verified against a live call - see
  `../AGENTS.md`'s "Read-path field handling" before trusting it fully.
- **`list()`'s response is always the `{ modules, total, page, per_page }` envelope** - there's no
  plain-array shape the way clients' `is_global`-filtered list has. `index.ts`'s `list()` unwraps
  `.modules` from each page itself before handing items to `paginateAll` (which still only knows
  about plain arrays, entity-agnostic as ever).
- **A module can't be renamed after creation** - `update-action-module.ts` only ever accepts
  `{ code, secrets, dependencies }`; `name` is stripped from a write body the same way read-only
  fields are, not because it's read-only but because this call rejects it outright.

## Version reconciliation (built in `packages/tenant-config`)

Publishing a new version bumps `latest_version_number` on the module (API-side only - not
persisted to local config, see above), but doesn't touch any Action that references this module by
`{ module_name, module_version_number }` - those references go stale until something explicitly
reconciles them. As decided (confirmed with the user, 2026-11-23), this is push-orchestration logic
spanning two entities, so it isn't in this directory - it's
`packages/tenant-config/src/reconcileModuleVersion.ts`, reading the new version number directly
off `publishVersion()`'s own response (via `entityRegistry.ts`'s `publishAfterWrite` hook on the
`action-modules` entity), not a local copy of `latest_version_number` (there still isn't one). Per
a later decision (confirmed with the user, 2026-12-06): every local Action referencing the module is
found, the user is asked once whether to bump and redeploy all of them, and a "yes" updates each
one's `modules[]` entry and deploys it unconditionally - independent of that Action's own `deployed`
flag. Wired into both `push` and `watch`.

Only the version _number_ is ever written to a local Action file - `module_id`/`module_version_id`
are never stored locally at all (confirmed with the user, 2026-12-11). Resolving those two ids
live, right before every Action create/update (whether that Action already existed or is being
imported for the first time, e.g. alongside a brand-new module in the same run), is a separate,
more general piece of push-orchestration logic:
`packages/tenant-config/src/resolveActionModuleReferences.ts`, wired into every
`pushSingleFile`/`importSingleFile` call via `entityRegistry.ts`'s `resolveReferences` hook on the
`actions` entity. It looks the named module up via `list()`, lists its versions
(`list-action-module-versions.ts` below) to resolve `module_version_number` to a real
`module_version_id`, and - when a local Action omits `module_version_number` entirely - resolves to
the module's current latest published version instead, mirroring `auth0-deploy-cli`'s own
`enrichActionWithModuleIds`. `actions/exportFields.ts`'s `stripActionModuleReferenceIds` strips the
resolved ids back out of every create/update/get response before it's ever written to a local file,
so `reconcileModuleVersion.ts` above only ever needs to know about the version number, never either
id.

## Endpoints

- `get-action-module.ts` - `GET /actions/modules/:id`
- `list-action-modules.ts` - `GET /actions/modules` (single page; `index.ts`'s `list()` walks
  every page and unwraps the envelope)
- `create-action-module.ts` - `POST /actions/modules`
- `update-action-module.ts` - `PATCH /actions/modules/:id`
- `delete-action-module.ts` - `DELETE /actions/modules/:id`
- `publish-action-module-version.ts` - `POST /actions/modules/:id/versions`
- `list-action-module-versions.ts` - `GET /actions/modules/:id/versions` (single page; `index.ts`'s
  `listVersions()` walks every page and unwraps the envelope) - never written to local config
  itself, only used in-memory by `resolveActionModuleReferences.ts` above
