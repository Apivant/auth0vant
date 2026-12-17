**Original context**

Requested 2026-12-06, right after project 007's plan doc was written (same session as project
006's Action Modules work). The user: "Let's look at tenant settings after you're done with the
project doc. I want the entity to be called 'settings' with a directory and a JSON file within."

Audience: an agent resuming this work with no prior conversation history. Re-read the actual code
before trusting anything below - this reflects its shape as of 2026-12-06 and will drift.

---

## Why this one was different from clients/actions/action-modules

Tenant settings is a **singleton** - one record, no id, no list/create/delete, just a get/update
pair against a fixed resource (`GET`/`PATCH /tenants/settings`). Every entity built so far
(`clients`, `actions`, `action-modules`) is a normal collection resource. `entityRegistry.ts`'s
`EntityDefinition` interface required `list`/`create`/`delete`/`identifierField` on every entity
before this - none of those are meaningful for a singleton, so this required extending that
interface, not just adding a registry entry. `packages/core/src/management-api/AGENTS.md` had
already named this exact gap ("confirm before leaning on `isSingleton` structurally for the first
genuinely ambiguous case") - this was that case, confirmed with the user before writing any code
(see "Decisions confirmed" below).

## Legacy logic checked against deploy-cli's actual tenant handler (not memory)

- **Skip - the `_in_minutes` write field exists but isn't needed.** deploy-cli converts
  `session_lifetime`/`idle_session_lifetime`/etc. (hours) to `*_in_minutes` fields before every
  write. First pass of this review concluded that field was removed from the current API - wrong;
  a second check against the real request type
  (`node_modules/auth0/dist/cjs/management/api/requests/requests.d.ts`, not the response type in
  `types.d.ts` - these are two different files and checking only one gave a wrong answer the first
  time) showed `session_lifetime_in_minutes` etc. still exist as an **alternative**, mutually
  exclusive with the hours field. Since local config already stores hours (matching both the GET
  response and what's already in `tenants/apivant-demo-00/settings/settings.json`), there's no
  reason to introduce the minutes conversion - the hours field round-trips on write as-is. Lesson
  re-confirmed for whoever reads this next: a response type and a request type for the "same" API
  can live in different files with different field lists - check both before concluding a field is
  gone.
- **Port - still current.** `error_page`/`guardian_mfa_page`/`change_password` all still return
  real embedded HTML on every GET (confirmed against the SDK's own
  `TenantSettingsErrorPage`/`TenantSettingsGuardianPage`/`TenantSettingsPasswordPage` types, each
  carrying an `html` field) - redundant with this project's own `validate/entity-handlers/
errorPageTemplate/`. Excluded via `settings/exportFields.ts`, same read-path-exclusion pattern as
  `client_secret` or actions' `current_version`.
- **Write-path strip**: only `sandbox_versions_available` - confirmed by diffing every field name
  in the GET response type against the UPDATE request type; it's the _only_ one present on one but
  not the other. Much shorter list than clients' own `STRIPPED_UPDATE_FIELDS`.
- **Skipped entirely (by the user's own choice)**: deploy-cli's hardcoded `allowedTenantFlags`
  allowlist, which silently drops any tenant `flags` key not on its own curated list before every
  write. Not ported, not built as a validate check either - "skip entirely" was the explicit
  choice. If this ever becomes a real problem (an undocumented/internal flag causing a bad write),
  the natural fix per this repo's own established boundary would be a new
  `validate/entity-handlers/tenantSettings/tenantSettingsUnknownFlag.ts` check, not a silent
  write-path strip.

## Decisions confirmed with the user (2026-12-06) and what was built

1. **Singleton structure: extend `EntityDefinition` generically** (not a bespoke one-off outside
   `entityRegistry.ts`). Built:
   - `isSingleton?: boolean` added; `list`/`create`/`delete`/`identifierField` all made optional,
     required only when `isSingleton` is falsy (see each field's own doc comment in
     `entityRegistry.ts` for exactly which commands skip what).
   - `get(api, id)`/`update(api, id, body)` keep their existing signatures unchanged - a singleton
     entry's own closures just ignore the `id` argument they're still passed (`get: (api) =>
api.settings.get()`), rather than every generic call site needing two different call shapes.
   - A new shared `isExistingRecord(entity, record)` helper in `pushEntity.ts` (exported, reused by
     `watch.ts`) replaces every `typeof record[entity.identifierField] !== "string"` check - `true`
     unconditionally for a singleton (it always exists, never "new"/importable).
   - Touched: `entityRegistry.ts`, `pushEntity.ts`, `pullEntity.ts`, `cloneEntity.ts`,
     `deleteEntity.ts`, `commands/delete.ts`, `commands/watch.ts`, `localEntityFiles.ts` (one
     type-safety guard in `localRecordsById`, never actually exercised for a singleton in
     practice).
2. **File location: migrated fully to `settings/settings.json`**, replacing the old root-level
   `tenant.json`. `validate/runValidate.ts`'s `SUPPORTED_ENTITIES`/`getEntityFiles`/
   `loadAndValidate` renamed `"tenant-settings"` → `"settings"` throughout (now matches
   `entityRegistry.ts`'s name exactly - previously `demo validate --entity tenant-settings` vs.
   `demo push --entity settings` would have been two different flag values for the same data) and
   dropped its special-cased root-path branch entirely - `settings` now falls through
   `getEntityFiles`'s ordinary `entityDirPath` + flat-`.json` logic like any other entity, no
   special-casing needed once the path matched the registry's own convention.
   The physical file was moved (`git mv tenants/apivant-demo-00/tenant.json
tenants/apivant-demo-00/settings/settings.json`) - checked its content first, already clean (no
   page-content fields, no `sandbox_versions_available`), nothing to launder.
   **Found and fixed two consumers outside `packages/tenant-config` that the original review
   missed** (only searched inside that one package before deciding to migrate):
   - `packages/app/src/readTenantConfig.ts` - the **live demo app** itself reads `friendly_name`
     from `tenant.json` at the tenant root for display. Fixed to read
     `settings/settings.json` instead (its own test updated to match) - this would otherwise have
     been a silent regression (falls back to raw domain name, doesn't throw) rather than a loud
     break, which is exactly why it's worth flagging here rather than trusting "it would have
     errored if it mattered."
   - `src/scripts/{export,import,watch}.ts` - the **legacy pre-`packages/tenant-config` scripts**
     (what this whole multi-project effort is replacing, per project 001) still reference
     `tenant.json` at the tenant root directly. **Deliberately not touched** - out of scope for
     this entity's migration, and those scripts are already on a path to retirement as more
     entities move over. Flagged to the user rather than silently fixed or silently ignored. If
     anyone still relies on `export`/`import`/`watch` (the old ones, not `push`/`pull`/`watch2`)
     for tenant settings specifically, that still expects the file at the old root path.
3. **Flags allowlist: skipped entirely** (see "Legacy logic" above).
4. **Command scope: pull, push, watch, _and_ clone** (all four, not just the first three
   recommended) - delete explicitly excluded, but not silently: `delete --file` on a singleton
   still works and does something real (removes the local file only - there's genuinely nothing to
   delete remotely, tenant settings always exists), while `delete --all`/`--entity settings`
   (orphan-scanning, which needs a `list()` a singleton doesn't have) now filters singleton
   entities out of batch sweeps and throws a clear, actionable error on an explicit
   `--entity settings` naming one directly, rather than crashing on a missing method or silently
   doing nothing.

## New core module: `packages/core/src/management-api/settings/`

Same three-file-per-endpoint shape as `clients`/`actions`/`action-modules` (`get-settings.ts`,
`update-settings.ts`, `exportFields.ts`, rolled up by `index.ts`), wired into the composition root
(`management-api/index.ts`) as `api.settings`. Scopes: `read:tenant_settings` /
`update:tenant_settings` (confirmed present in the SDK's own types, not guessed).

## Tests

- `settings/index.test.ts`, `settings/update-settings.test.ts` - the module itself (field
  stripping, scope checks), same pattern as `actions-modules/index.test.ts`.
- Singleton-path tests added to `pullEntity.test.ts`, `pushEntity.test.ts` (new `describe("singleton
entities", ...)` block), `cloneEntity.test.ts`, `deleteEntity.test.ts`, `entityRegistry.test.ts` -
  each exercises the new branch/guard added to that file, using a small `fakeSingletonEntity`
  fixture local to each test file (not shared - kept each file's fixture self-contained, matching
  how `fakeEntity`/`fakeActionEntity` were already done per-file rather than through a shared
  fixtures module).
- `packages/app/src/readTenantConfig.test.ts` updated for the new path.

## Still open / not addressed this session

- `src/scripts/{export,import,watch}.ts` still read/write `tenant.json` at the tenant root - not
  migrated, not in scope (see above).
- The `allowedTenantFlags`-equivalent validate check, if ever wanted (see "Legacy logic" above) -
  not built, explicitly skipped by the user's own choice.
- `generate` support for a `settings` template doesn't exist and wasn't discussed - tenant settings
  isn't the kind of thing you'd scaffold from a template anyway (there's only ever one, already
  live on any real tenant), so this is likely permanently out of scope rather than deferred, unlike
  Action Modules' `generate` gap in project 006.
- Project 007's integration test script explicitly excludes `settings` from its scope (no
  id, not creatable/deletable) - this entity doesn't change that plan.
