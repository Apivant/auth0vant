
Need to address:

- When Actions and Modules are imported at the same time, Modules need to be deployed first, then data needs to be added to the Actions as well
- Management API requires module data that does not need to be stored in the local files and cannot be modified on push. The deploy CLI does this with a version number, which is preferrable to an ID
- Need to tihnk about `generate` and `clone` cases, not just updating what's already deployed

Notes here:

- Just addressing packages/core entities, not changing any Deploy CLI functions. There might be helpful logic in the Deploy CLI package, though - `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers`
- The tenant here `/Users/joshcanhelp/Code/apivant-demo-tenant` is a test tenant and be called directly to check for API behavior and data. Feel free to create/delete/update new resources to test.

## Decisions (confirmed with the user, 2026-12-11)

- **Local Action schema**: `modules[]` entries store only `{ module_name, module_version_number? }`
  - never `module_id`/`module_version_id`. Those ids are a live-resolution concern only, same as
  `auth0-deploy-cli`'s own dump format (`src/context/directory/handlers/actions.ts`'s
  `mapToAction`) - nothing tenant-specific is ever hand-edited or carried over by clone.
  `module_version_number` itself is optional:
  - If present, it's used as-is to resolve the module's id/version-id at push/import time.
  - **If absent, the module's current latest published version number is looked up and written
    back into the local file before the Action is created/updated** - this is the mechanism for
    both a freshly generated Action (no version number yet) and a cloned one (clone should omit
    `module_version_number` entirely when copying a `modules[]` entry, the same way it already
    omits `identifierField`, rather than copying the source tenant's stale version number across).
- **ID resolution happens live, on every push/import, not just after a republish.** Mirrors
  `auth0-deploy-cli`'s `enrichActionWithModuleIds` (`src/tools/auth0/handlers/actions.ts`): look up
  the action-module by name, list its versions (new endpoint needed -
  `GET /actions/modules/:id/versions`, not yet built anywhere in `packages/core`), resolve
  `module_version_number` -> `module_id`/`module_version_id` (or resolve "latest" per the bullet
  above when no version number is given), and build the real request body from that - never from
  whatever happened to be in the local file. This cross-entity lookup belongs in
  `packages/tenant-config`, not `packages/core/src/management-api` (per that directory's own
  `AGENTS.md` layering rule).
- **The brand-new-Action + brand-new-Module case needs no special-case reconciliation.** Because
  resolution now happens at request-build time for every create/update (new or existing), a
  never-before-pushed Action importing in the same session as a never-before-published Module just
  goes through the same resolution path as any other push. `reconcileActionModuleVersion`
  (`packages/tenant-config/src/reconcileModuleVersion.ts`) stays scoped to its current job only:
  bumping and redeploying an **already-pushed** Action after its referenced module gets a new
  published version - it is not extended to handle not-yet-imported Actions.
- **`push --import` should learn cross-entity dependency ordering.** Today it only imports one
  entity type per invocation (`runImport` in `commands/push.ts` reads `options.entity?.[0]`, no
  loop across entities). This plan adds automatic ordering so importing "everything new" imports
  action-modules before actions that reference them, without the user needing to know or remember
  that order.
- **Module-aware `generate` is deferred.** `generate/entity-handlers/actions.ts` is not touched by
  this plan - a generated Action's `modules[]` (if any) is filled in by hand for now, same as any
  other field a template doesn't set.
- Fixed separately, not part of this plan's scope: a stale cross-reference in
  `packages/core/src/management-api/actions/README.md` pointing at a "Known gap, not yet designed"
  section in `actions-modules/README.md` that no longer exists by that name.

## Status as of 2026-12-12 - handoff notes for a new session

**Built and committed** (`d3b55d4 feat: handle action modules by name and version number`):

- `packages/core/src/management-api/actions-modules/list-action-module-versions.ts` +
  `listVersions()` - new `GET /actions/modules/:id/versions` support, needed to resolve a version
  number to a version id.
- `packages/tenant-config/src/resolveActionModuleReferences.ts` - the live resolution step itself
  (name -> id, version number -> version id, defaults to the module's latest published version
  when a local Action omits `module_version_number`). Wired in via a new `resolveReferences` hook
  on `EntityDefinition` (`entityRegistry.ts`), called from `pushEntity.ts`'s `pushSingleFile`/
  `importSingleFile` before every create/update - covers the brand-new-Action-plus-brand-new-Module
  case for free, no special-casing needed.
- `actions/exportFields.ts`'s `stripActionModuleReferenceIds` - strips `module_id`/
  `module_version_id` back out of every get/list/create/update response before it reaches local
  disk, so those ids are never something to hand-edit or carry over on clone.
- `reconcileModuleVersion.ts` simplified to match - it only ever writes `module_version_number`
  locally now; the id resolution above handles the rest on the push it already triggers.
- `cloneEntity.ts` drops `module_version_number` from a cloned Action's `modules[]` entries
  (scoped to `entity.name === "actions"`) - tenant-specific, so resolution's own "no number means
  latest" fallback is what picks it up correctly in the destination tenant.
- `push --import` now orders multiple entities by `ENTITY_REGISTRY`'s own registration order
  (action-modules before actions) regardless of flag order, and - bigger UX change - the bare
  (no `--entity`/`--all`) case no longer asks "which entity type?" first: it lists every actually-
  importable file across every entity directly, and exits immediately with a plain message (no
  prompt, no thrown error) when there's nothing new anywhere in the tenant.
- `generate` now has a working "Action Module" type (`generate/entity-handlers/actionModules.ts`,
  mirroring `actions.ts`'s own shape) - previously selectable (since a template existed) but
  unimplemented, so picking it crashed. Module names are validated against the Management API's
  real constraint (`^[a-z0-9][a-z0-9_-]*$`), not just filesystem-safety, with the suggested default
  auto-lowercased so hitting enter works. `generate`'s entity-type menu is now alphabetized too.

**Also built and committed** (`04bce8a feat: code property on actions and modules optional`):

- The `code`/`body` property (`entity.codeField`) is now optional on disk for every codeField
  entity (actions, action-modules, branding-ulp) - `localEntityFiles.ts`'s `writeEntityRecord`/
  `readEntityRecord`, `validate/runValidate.ts` (had its own separate, parallel implementation of
  the same read-path logic, same bug, now fixed the same way), and both `generate` handlers (no
  longer write the property into fresh output). Final shape, per the user's own correction mid-
  session: it's **sticky per file** - if a local file already has the property, every later write
  keeps writing it back (as a path breadcrumb, re-derived fresh each time); if it doesn't, it stays
  without one. Reading always resolves the real inline source from the sidecar file itself,
  regardless of what the property says or whether it's there at all.

**Real bugs found and fixed along the way** (worth knowing about, not just design decisions):

- `actions/README.md` and `actions-modules/README.md` had a stale cross-reference to a "Known gap,
  not yet designed" section that had since been renamed "Version reconciliation" - fixed.
- The `Action Module > Logger` template (separate `auth0-templates` repo) never set
  `all_changes_published: true` the way `Action > Post-Login > Testing`'s own template sets
  `deployed: true` - so a freshly generated-and-imported module was created but silently left
  unpublished, and pushing an Action that referenced it by name alone (no version number) failed
  with "has never been published". Fixed the template, and fixed the user's own already-generated
  local module file (separate `apivant-demo-tenant` repo) the same way, by hand, to unblock live
  testing.

## Everything below confirmed live against `apivant-demo-00`, 2026-12-12/13

All three "still open" items from the previous handoff are now done - a fresh session doesn't need
to redo any of this.

**Full live round-trip, multi-module, multi-version, explicit version pinning** - all confirmed
against the real tenant (not just mocks), including raw `curl`-against-the-Management-API checks
(bypassing this project's own code) to verify what was actually sent, not just what the local file
says afterward:

- A second real module (`action-modules/logger-two`) was generated and imported/published live
  alongside the existing `logger`.
- `[Post-Login] Testing`'s `modules[]` was pushed referencing **both** modules at once - multi-
  module resolution confirmed via a direct `GET /actions/actions/:id` showing both
  `module_id`/`module_version_id` correctly resolved.
- `logger` was bumped to a second published version (edited `code.js`, `all_changes_published`
  already `true` locally, pushed again) - confirmed two real versions exist via
  `GET /actions/modules/:id/versions`.
- **Explicit version pinning holds even once a newer version exists**: with `logger` pinned to
  `module_version_number: 1` and version 2 published, the live action's `module_version_id` still
  matched version 1's own id exactly - resolution never silently "helpfully" upgrades a pinned
  reference.
- **Omitting the version number resolves to whatever's actually latest**: removing
  `module_version_number` for `logger` and pushing again correctly resolved to version 2's id, and
  the local file got `module_version_number: 2` written back automatically.
- Declining `reconcileAfterModulePublish`'s confirmation prompt (`n`) correctly left the local
  Action file completely untouched - confirmed by its unchanged `updated_at`.
- **Testing gotcha, not a product bug**: driving this CLI's multi-step prompts (`generate`'s
  entity-type → template → name sequence) via piped/redirected stdin fails unless each answer is
  paced ~2s apart - `tsx`'s startup/module-load time means a whole batch of answers delivered in
  one burst arrives before the second `readline.question()` call is even listening, so later lines
  get silently dropped and the process eventually dies with "Detected unsettled top-level await."
  Real interactive use (a human typing) never hits this - input only arrives once asked for. Worth
  remembering next time something needs to be scripted end-to-end rather than unit-tested.

**Live `clone` test** - `demo clone --from apivant-demo-00 --to apivant-demo-00-clone-test --entity
action-modules --entity actions`, run for real (not mocked), then deleted again once verified
(local-file-only destination, never connected to Auth0 or pushed anywhere):

- Both entities' identifiers (`id`) were stripped on the destination side, source left untouched.
- `module_version_number` was stripped from **both** of the cloned action's `modules[]` entries
  (the multi-module case too, not just a single reference) - confirms `cloneEntity.ts`'s fix
  generalizes correctly.
- Sidecar `code.js` files carried over correctly for every cloned record.
- No `.env`/`.auth0vant.json` created on the destination side (clone correctly leaves tenant
  connection setup to `init`), and `clone` printed its "isn't connected to Auth0 yet" message
  correctly.
- **Not done**: actually pushing a clone destination to a second, genuinely separate live Auth0
  tenant (there's no second tenant/credentials available in this environment) - what was verified
  is clone's own local-file mechanics, which is everything this project's own code is responsible
  for either way.

**Module-aware `generate` for Actions - built** (previously deferred, now done):

- `generate/entity-handlers/actions.ts`'s `handleAction` now offers to wire up any local
  `action-modules` a new Action should reference - skipped entirely (no prompt at all) when none
  exist locally yet. A chosen module is added by name only, no version number, same "resolves to
  latest" convention as everywhere else. New exported `selectActionModules` reads each local
  module's real API `name` from its own `metadata.json` (falling back to the directory name only
  if that can't be read), not just the directory name, since they can differ.
- Extracted `selectMultiple` (the "pick one, several, or all" prompt loop) out of `commands/
  clone.ts` into its own `packages/tenant-config/src/selectMultiple.ts` so both `clone.ts` and the
  new Action handler share one implementation - it now takes a `doneLabel` parameter so each
  caller can phrase "stop picking" in its own words.
- Confirmed live: generating a new Action and choosing both `logger` and `logger-two` via this new
  prompt produced a `modules[]` array that pushed and resolved correctly.
- README (`packages/tenant-config/README.md`'s `generate` section) updated to describe this and to
  list `Action Module` as a real entity type (it was missing from that sentence even before today).

**Live resources left behind in `apivant-demo-tenant` / `apivant-demo-00`** (the user may want to
clean these up, or keep them as working multi-module example content - deliberately not deleted
without being asked, since deleting is harder to reverse than creating):

- A second real, published action module: `action-modules/logger-two`.
- `logger` now has 2 published versions (version 2 is a trivial code-comment change).
- `[Post-Login] Testing`'s `modules[]` now references both `logger` (pinned to version 2, was
  version 1) and `logger-two` (latest) - previously only referenced `logger` at version 1.

**Still open / untouched by this session**:

- `generate --import` (pushing immediately after generating) is still unimplemented
  (`commands/generate.ts` asserts against it) - pre-existing, unrelated to this plan, just adjacent.

**Housekeeping for a fresh session**: `auth0-templates` and `apivant-demo-tenant` are separate git
repos from this one - edits made under `/Users/joshcanhelp/Code/auth0-templates/...` and
`/Users/joshcanhelp/Code/apivant-demo-tenant/...` this session won't show up in this repo's own
`git status`, so check those separately before assuming nothing changed there. This repo's own
`selectMultiple.ts`/`selectMultiple.test.ts` and the `actions.ts` generate changes are **not yet
committed** as of this handoff.