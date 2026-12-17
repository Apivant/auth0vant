# 009 Add universal login template and partials

OpenAPI references are here:

/Users/joshcanhelp/Code/auth0-config-demo-modules/tools/openapi/reference/branding.md
/Users/joshcanhelp/Code/auth0-config-demo-modules/tools/openapi/reference/prompts.md

This project is for adding:

- `/branding/templates/universal-login` - `universal-login-template` entity
- `/prompts/{prompt}/partials` -> `prompts-partials` entity

Deploy CLI logic to potentially port over is here:

- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/prompts.ts`
- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/branding.ts`
- `/Users/joshcanhelp/Code/auth0-config-demo-modules/src/deploy/buildPromptPartials.ts`

A few notes about functionality:

- These files are Liquid templates and should be saved with that extension
- The `buildPromptPartials` builds a JSON file that points to templates. That might just be just a deploy CLI thing. If these can be deployed directly to endpoints, let's do that and use the file name or directory structure to figure out where it goes.

---

**Agent notes:**

Audience: an agent resuming this work with no prior conversation history. This isn't
documentation of what exists (read the code for that) - it's the state as of the first
implementation pass (2026-12-08), the decisions made and why, and what's still open. Re-read the
actual files before acting on anything below.

## Decisions confirmed with the user (2026-12-08), before any code was written

1. **`prompts-partials`'s Liquid content: nested `.liquid` sidecar files**, one per
   screen/insertion-point, not inlined into the JSON. Matches `auth0-deploy-cli`'s own convention
   and - more importantly - matches a template folder that already exists in this project's own
   `../auth0-templates/templates/Partial > Signup > Required field/form-content-end.liquid`. Not
   yet built (see "prompts-partials - not started" below) - this entity needs the `codeField`
   mechanism extended further than universal-login-template did (see next section), since one
   partials record can have several Liquid fields, not just one.
2. **No delete support for either entity in this pass.** Pull/push/clone/watch only, matching the
   existing `settings` singleton precedent - "clearing" a template or partial is just pushing
   empty/default content. `universal-login-template` does have a real `DELETE` endpoint, but
   singletons are filtered out of every delete code path today (`deleteEntity.ts`,
   `commands/delete.ts`) - wiring it in would mean new, singleton-specific delete handling, out of
   scope here.
3. **`generate`/`validate` support deferred**, same reasoning as Action Modules in project 006 -
   only one real template folder exists in `auth0-templates` so far (the Partial one above), and
   no `universal-login-template` folder exists at all.

## `universal-login-template` - built 2026-12-08

- `packages/core/src/management-api/universal-login-template/` - `get-`/`update-` request builders
  plus `createUniversalLoginTemplateNamespace`, following the `settings/` singleton pattern
  exactly. One real wrinkle: the Management API's GET response field is `body`
  (`Management.GetUniversalLoginTemplate`), but PUT expects the content under `template`
  (`Management.UpdateUniversalLoginTemplateRequestContent`) - confirmed against the installed
  `auth0` SDK's own types, not assumed. Kept the field named `body` everywhere in this project
  (local record, params type) for one consistent name throughout pull/push; only
  `update-universal-login-template.ts`'s request builder knows about the `body`→`template`
  rename. PUT itself returns no body (204), so `update()` just echoes `{ body: params.body }`
  back rather than re-fetching.
- Wired into the composition root (`management-api/index.ts`) and `entityRegistry.ts` (new entry:
  `isSingleton: true`, `codeField: "body"`, `codeFileExtension: ".liquid"`,
  `fileName: () => "template"`) - a pull writes
  `universal-login-template/template/metadata.json` + `universal-login-template/template/body.liquid`.
- **`codeField` generalized to support a configurable sidecar extension.** Previously
  `localEntityFiles.ts` hard-coded the sidecar as `code.js` for every `codeField` entity
  (actions/action-modules). Added `EntityDefinition.codeFileExtension` (defaults to `.js`, so
  actions/action-modules are unaffected) and a `codeSidecarFileName()` helper deriving the sidecar
  name as `${entity.codeField}${entity.codeFileExtension ?? ".js"}` - `"body.liquid"` for this
  entity. This combination (`isSingleton` + `codeField`) hadn't been exercised before; nothing in
  `pullEntity.ts`/`pushEntity.ts`/`localEntityFiles.ts` needed to change beyond the extension
  itself - the two flags turned out to be fully orthogonal in the existing code.
- **Bug found and fixed the same day**: a tenant that's never configured a custom Universal Login
  template 404s on `GET /branding/templates/universal-login` - a real, expected state, not an
  error. `pullEntity.ts`'s singleton branch didn't catch this, so `pull --all`/`--entity
  universal-login-template` (and the bare interactive "entity"/"local" pull modes) crashed the
  whole command outright. Fixed by catching a 404 there specifically (re-throwing anything else)
  and treating it as "nothing to pull" - if a local file already exists from before the template
  was removed on the tenant, it's collected into `staleFiles` instead (same treatment a
  disappeared collection record gets), so the caller still prompts before deleting it rather than
  silently leaving a stale file or silently deleting it. The single-file pull path (`--file`, the
  interactive "specific file" picker) already handled this correctly before this fix - its 404
  catch lives one layer up, in `commands/pull.ts`'s `pullSingleFileOrConfirmDeletion`, which never
  assumed a singleton always exists.
  - **Likely relevant to `prompts-partials` too** - a prompt with no partials configured yet may
    well 404 the same way (not confirmed against a real tenant). Check this before assuming
    partials' `get()` always succeeds.
- Tests: `universal-login-template/index.test.ts`, `update-universal-login-template.test.ts`,
  `entityRegistry.test.ts`'s own `describe("universal-login-template", ...)` block,
  `localEntityFiles.test.ts`'s `codeFileExtension` coverage, and `pullEntity.test.ts`'s new
  404/stale-file/non-404-still-throws cases.
- **Second bug found and fixed, 2026-12-08 (reported by the user as "watch doesn't pick up ULP
  template changes")**: `watchEventFileName.ts`'s `baseFileNameFromWatchEvent` - which works out
  which record a raw `fs.watch` event belongs to - hard-coded a codeField entity's sidecar file
  name as literally `"code.js"`, left over from when actions/action-modules were the only codeField
  entities and every one of them used the `.js` default. Never updated when
  `codeFileExtension`/`"body.liquid"` was added for this entity above, so every edit to
  `universal-login-template/template/body.liquid` was silently ignored by `watch` - the event fired,
  matched neither `"metadata.json"` nor `"code.js"`, and was dropped. Fixed by deriving the real
  expected sidecar name from `entity.codeField`/`entity.codeFileExtension` instead of hard-coding
  it, same formula `localEntityFiles.ts`'s own (private) `codeSidecarFileName` already uses.
  - **`prompts-partials` was broken the same way, worse** - the old function only ever matched
    exactly one path segment past the base file name
    (`<baseFileName>/metadata.json` or `<baseFileName>/code.js`), so any nested sidecar two or more
    levels deep (`<prompt>/<screen>/<insertion-point>.liquid`) could never match regardless of
    extension. Fixed in the same pass: a `nestedCodeFields` entity now matches `metadata.json`
    directly under the base, or any file at any depth whose name ends in `codeFileExtension`.
  - `localEntityFiles.ts`'s own `hasCodeSidecars` (the "does this entity store records as a
    directory" check already used throughout that module) is now exported, so `watchEventFileName.ts`
    and `watch.ts`'s own `recordLabel` (same `entity.codeField`-only bug, but cosmetic - just the
    pending-change display string) both reuse one source of truth instead of three near-duplicate
    checks drifting independently again.
  - Tests: `watchEventFileName.test.ts`'s new cases for `universal-login-template` (metadata.json,
    the real `body.liquid` sidecar, and a same-extension-but-wrong-name file correctly ignored) and
    `prompts-partials` (metadata.json, an arbitrarily-nested sidecar, wrong extension, and the
    not-yet-in-a-record's-own-directory case).

## `prompts-partials` - built 2026-12-08

- **Fixed prompt set, no list endpoint.** Confirmed via the installed `auth0` SDK's
  `Management.PartialGroupsEnum`: `login`, `login-id`, `login-password`, `login-passwordless`,
  `signup`, `signup-id`, `signup-password`, `customized-consent`, `passkeys`, `confirmation`.
  `promptPartialsEntity.ts`'s `listPromptPartialsRecords` synthesizes this fixed set and calls
  `get()` once per prompt name in parallel, same shape as `mfaEntity.ts`'s own `listMfaRecords`. A
  prompt with nothing configured 404s on `get()` rather than erroring - skipped on `list()` (same
  `isUnconfiguredPartialsError` pattern as `mfa`'s 404/403 skip, and as `universal-login-template`'s
  own 404 handling), re-thrown as a real error from a single-file pull/push. **It doesn't always
  404, though** - confirmed via `auth0-deploy-cli`'s own `PromptsHandler`, which runs every
  `get()` response through lodash's `isEmpty()` before treating it as real content, implying the
  endpoint can also answer 200 with an empty body. `isUnconfiguredPartialsRecord` (just "nothing
  beyond the synthesized `id`") catches that case in `list()` too, so bulk pull skips it the same
  way it skips a 404.
- **Nested content, several sidecars per record - new `EntityDefinition` mechanism.** A partials
  response is a nested object (`{ "<screen>": { "<insertion-point>": "<liquid>" } }`), not the one
  flat string the existing `codeField` mechanism handles. Added `nestedCodeFields?: boolean`
  alongside it (mutually exclusive, not generalized into the same flag, since the semantics really
  differ - one named field vs. "every field but the id is a tree of code") -
  `localEntityFiles.ts`'s `writeNestedCodeFields`/`readNestedCodeFieldsTree` recursively
  sidecar every string leaf under any top-level field except `identifierField`, landing at
  `tenants/<tenant>/prompts-partials/<prompt>/<screen>/<insertion-point>.liquid` - exactly
  `auth0-deploy-cli`'s and `buildPromptPartials.ts`'s own directory convention, just rooted under
  this project's own `prompts-partials/<prompt>/` instead of their `prompts/partials/<prompt>/`.
  Deliberately asymmetric with the write side: **reading never trusts metadata.json's own stored
  paths/structure for these fields** - it walks the real directory tree instead (recursing into
  subdirectories, reading every file matching `codeFileExtension`), same reasoning the single-field
  `codeField` case already documented (a directory renamed by hand outside this tool shouldn't
  silently break), just carried all the way through since there's no static field name to fall
  back on here. `hasCodeSidecars()` (checks `codeField || nestedCodeFields`) replaced every other
  `entity.codeField` truthiness check in `localEntityFiles.ts` that only cared "does this entity
  store records as a directory" (`metadataFilePath`, `removeLocalRecord`,
  `confirmAndRemoveMissingRecord`, `localFileNames`) - the existing single-field codeField
  read/write logic itself (actions/action-modules/universal-login-template) is untouched.
- **No create/delete, only get/set** - matches the user's decision #2 above, and mirrors `mfa`
  (which also has no `create`). `identifierField: "id"` is synthesized onto each record the same
  way `mfaEntity.ts` does for its own sub-resources.
- `packages/core/src/management-api/prompts-partials/` - `get-`/`set-` request builders
  (`GET`/`PUT /prompts/{prompt}/partials`, scopes `read:prompts`/`update:prompts`) plus
  `createPromptPartialsNamespace`, wired into the composition root as `api.promptPartials`. `PUT`
  returns no body (204) - same as `universal-login-template` - so `set()` echoes the pushed screens
  back.
- `packages/tenant-config/src/promptPartialsEntity.ts` mirrors `mfaEntity.ts` structurally
  (`listPromptPartialsRecords`/`getPromptPartialsRecord`/`updatePromptPartialsRecord`), registered
  in `entityRegistry.ts` as `"prompts-partials"`.
- **`buildPromptPartials.ts` was deliberately left untouched and is not used by this entity** -
  the user explicitly asked not to remove it yet, even though it's no longer needed for this
  project's own pull/push flow (partials push directly per prompt now, no aggregated
  `partials.json`). It still exists at `src/deploy/buildPromptPartials.ts` for whatever
  deploy-CLI-facing flow depends on it - don't assume it's dead code.
- **Empty directories are cleaned up, not left behind** (added 2026-12-08, per user request - "only
  keep the directory if the partial is being used"). `writeEntityRecord` checks, for any
  `nestedCodeFields` entity, whether the record it's about to write has any real content left
  anywhere under it (`hasAnyCodeContent` - recursively true for any string, even `""`, false
  otherwise) besides `identifierField`. If not, it removes the whole
  `<entity>/<baseFileName>/` directory (`metadata.json` and every sidecar) instead of writing an
  empty shell, and skips the write entirely. This covers both directions: a push that empties out
  every local `.liquid` file for a prompt (readEntityRecord already only sends what's really still
  on disk, so the API response comes back with nothing left either), and a pull/single-file-refresh
  that comes back 200-but-empty (see `isUnconfiguredPartialsRecord` above). Deliberately scoped to
  "fully emptied" only, not partial reductions (removing one insertion point but not all) - that
  case needs no extra handling, since reading already walks the real directory rather than trusting
  JSON, so a file the user deleted by hand is already gone from what gets pushed; there's no orphan
  to clean up. This lives in the shared `localEntityFiles.ts` mechanism, not
  `promptPartialsEntity.ts` - any future `nestedCodeFields` entity gets it for free.
- Tests: `prompts-partials/index.test.ts`, `promptPartialsEntity.test.ts`,
  `entityRegistry.test.ts`'s own `describe("prompts-partials", ...)` block, and
  `localEntityFiles.test.ts`'s `nestedCodeFields sidecar round-trip` describe block (including a
  dedicated test proving a read ignores a deliberately stale path in metadata.json, and three tests
  for the empty-directory cleanup: fully emptied, empty-but-present screen objects, and that
  emptying one prompt leaves a sibling prompt's directory alone).
- `packages/tenant-config/README.md` updated (entity list, a short explanatory paragraph mirroring
  `mfa`'s own).

## Gap found and fixed: `clone`/`delete` assumed every non-singleton entity has create()/delete()

Found 2026-12-08 while tracing the `watch` bug above and double-checking every other place that
branches on entity shape - **not caused by this session's work, and not unique to
`prompts-partials`**. `mfa` (added before this project) already has the exact same shape - a
non-singleton with a synthetic `identifierField`, `list()`/`get()`/`update()`, but no `create()` or
`delete()` - and hits the same gap. Confirmed by reading the code, not by reproducing a crash
against a real tenant - this was (is, for the delete half) a latent risk, not a reported incident.

**`clone` half - fixed 2026-12-08.** `cloneEntity.ts`'s `cloneSingleFile` always stripped
`entity.identifierField` ("tenant-specific - cloning into a new tenant"). That's correct for a
server-assigned id (`client_id`) but was wrong for `mfa`/`prompts-partials`'s synthetic id - it
isn't tenant-specific at all, it's a fixed, structural value (which MFA sub-resource, which prompt
name) that's equally valid on any tenant. Stripping it left a cloned local file with no `id`, so
`isExistingRecord` saw it as "new" - push then tried `--import`, which calls
`entity.create!(api, resolved)` - undefined, a `TypeError` at runtime.

The user's own framing resolved this cleanly: **clone an entity with no `create()` the same way it
already copies a true singleton straight across** - don't strip the identifier, since there's
nothing that could ever recreate the record afterward anyway. No new `EntityDefinition` flag
needed - `!entity.create` already picks out exactly the right set (every true singleton already
has no `create()`, same as `mfa`/`prompts-partials`), so `cloneSingleFile` now skips
`stripFields` entirely whenever `entity.create` is undefined, copying the record (identifier
included) straight across. Test: `cloneEntity.test.ts`'s new
`describe("cloneSingleFile with an entity that has no create()", ...)`.

**`delete` half - fixed 2026-12-08.** The user's own direction: `prompts-partials` has no DELETE
endpoint, so "deleting" one should push blank content to the tenant and remove the local file -
same spirit as `clone`'s fix (treat "no real endpoint" as its own first-class case, not a crash).
`mfa` still has no equivalent - there's no sensible "blank" content for most of its disparate
sub-resources - so it stays genuinely undeletable, same as before, just without crashing now.

- **New `EntityDefinition.deleteByBlanking?(api, id): Promise<void>`** - called in `delete`'s place
  whenever `delete` itself is undefined. `prompts-partials` sets it to
  `(api, id) => updatePromptPartialsRecord(api, id, {})` - reuses the existing `update()` plumbing
  (which already strips the synthetic id and sends whatever's left straight through to
  `api.promptPartials.set()`) with an empty body, clearing every screen/insertion-point for that
  prompt. `mfa` still has neither `delete` nor `deleteByBlanking`.
- **`deleteEntity.ts`'s new `canDeleteEntity(entity)`** (`Boolean(entity.delete ||
  entity.deleteByBlanking)`) and `resolveDeleteFn(entity)` (picks whichever of the two is defined,
  asserting if neither is) replace the old `entity.delete!(api, id)` non-null-assertion call sites
  in `deleteRemoteRecords` and `deleteSingleFile` - the latter only even attempts a remote call
  when `canDeleteEntity(entity)` is true, falling back to local-file-only removal otherwise (the
  same path a singleton already took, now shared by any entity with neither capability - `mfa`
  today).
- **`commands/delete.ts`**: `--all`, `--entity`-list, and the bare interactive "entity"/"all" modes
  now filter `ENTITY_REGISTRY` with `!e.isSingleton && canDeleteEntity(e)` (was `!e.isSingleton`
  alone) - `mfa` no longer shows up as an orphan-scan candidate at all. An explicit
  `--entity mfa`/`--entity prompts-partials` still reaches `deleteOrphansAndReport` directly (it
  isn't filtered upfront the way the list-building modes are), so that function got its own
  `assert(canDeleteEntity(entity), ...)` alongside its existing singleton assert - `--entity mfa`
  now fails with a clear, scoped message instead of crashing mid-batch. `fileLabel` also switched
  from `entity.codeField` to `hasCodeSidecars` (the same cosmetic bug `watch.ts`'s `recordLabel`
  had - wrong display label, not a crash, but worth fixing in the same pass since it was right
  there).
- `entityRegistry.ts`'s stale `delete` doc comment rewritten to describe both `delete` and the new
  `deleteByBlanking`, instead of the no-longer-true "every non-singleton entity module has its own
  delete already."
- Tests: `deleteEntity.test.ts`'s new `describe("canDeleteEntity", ...)` block, a
  `deleteByBlanking`/no-capability-at-all pair of cases added to both `deleteRemoteRecords` and
  `deleteSingleFile`'s existing describe blocks, and `entityRegistry.test.ts`'s own
  `"deleteByBlanking() pushes blank content"` case.
- `packages/tenant-config/README.md`'s `delete` section updated with a paragraph covering all
  three shapes (singleton, `deleteByBlanking`, no capability at all).