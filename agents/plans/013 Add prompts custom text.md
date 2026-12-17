Previous plans for adding entities that might have good information for this:

- /Users/joshcanhelp/Code/auth0-config-demo-modules/agents/plans/011 Add branding theme, text, and custom domains.md
- /Users/joshcanhelp/Code/auth0-config-demo-modules/agents/plans/010 Generate command support for prompts-partials.md
- /Users/joshcanhelp/Code/auth0-config-demo-modules/agents/plans/009 Add universal login template and partials.md

Split off from project 011, which covered custom domains and branding (settings + theme) and
closed those out. This one is just the remaining item from that plan: `prompts.customText` -
`tools/openapi/reference/prompts.md`.

---

## OpenAPI endpoint

`prompts.customText.get(prompt, language)` / `.set(prompt, language, body)` only - no create/delete.
Scopes `read:prompts`/`update:prompts`. Confirmed against the installed SDK
(`node_modules/auth0/.../prompts/resources/customText/client/Client.mjs`):
`GET`/`PUT /prompts/{prompt}/custom-text/{language}`, PUT returns no body.

## Decisions (confirmed with the user, 2026-12-14)

- **Entity location:** its own top-level entity/directory, `prompts-text` - not grouped with
  `prompts-partials`. The two have genuinely different shapes (custom text is flat JSON across
  all ~35 prompts; partials is nested Liquid sidecars across a fixed 10-prompt subset), so mixing
  them under one entity would force two incompatible record shapes into one directory.
- **Local file naming:** flat composite filename, `prompts-text/<prompt>-<language>.json` (e.g.
  `login-en.json`). Reuses the existing flat-entity machinery in `localEntityFiles.ts` as-is - no
  changes needed there. Splitting the id back into `(prompt, language)` lives only in
  `promptsTextEntity.ts`'s `parsePromptsTextId` - it finds the *longest* matching name from the
  fixed prompt list, since several prompt names are themselves prefixes of others (`login` vs.
  `login-id`) and both halves can contain hyphens (`brute-force-protection`, `pt-BR`).
- **Delete support:** none yet - pull/push only for this build. No `deleteByBlanking`. A follow-up
  can add it later (matching `prompts-partials`' "set `{}`" precedent) once the core 2D fan-out is
  validated against a real tenant.

## `prompt`/`language` enums

- `prompt` is the OpenAPI schema's own `PromptGroupNameEnum` (37 entries) - **not**
  `prompts-partials`'s own 10-entry `PROMPT_PARTIAL_NAMES`, since custom text applies to every
  prompt, not just the partial-eligible ones. Hardcoded as `PROMPT_NAMES` in `promptsTextEntity.ts`.
  **Correction, 2026-12-14:** the list originally built here was copied from
  `auth0-deploy-cli`'s own hardcoded `promptTypes` (35 entries) and was already stale - missing
  `async-approval-flow` and `confirmation`. Fixed against a fresh `npm run openapi:update` pull.
  See "Keeping `PROMPT_NAMES` current" below for how this won't go unnoticed again.
- `language` isn't a fixed enum - it's the tenant's own `enabled_locales`, read via the existing
  `settings` entity's `get()` (`api.settings.get().enabled_locales`), same as `auth0-deploy-cli`'s
  own `getCustomTextSettings()`. No new API call needed - `promptsTextEntity.ts`'s `list()` just
  depends on `settings`'s `get()`, the first entity in this registry to depend on another's data.
- `list()` fans out `promptCount x localeCount` parallel `get()` calls, mirroring
  `mfaEntity.ts`/`promptPartialsEntity.ts`'s own "synthesize list from parallel gets" pattern, just
  two-dimensional instead of one. Skips a pair that 404s or answers 200 with an empty body (nothing
  configured), same dual handling as `prompts-partials`.

## Built

- `packages/core/src/management-api/prompts-custom-text/` - `get`/`set` request builders and
  namespace (`api.promptsCustomText`), registered in `management-api/index.ts`. Mirrors
  `prompts-partials`'s own module shape exactly.
- `packages/tenant-config/src/promptsTextEntity.ts` - `PROMPT_NAMES`, `parsePromptsTextId`,
  `listPromptsTextRecords`/`getPromptsTextRecord`/`updatePromptsTextRecord`.
- `entityRegistry.ts`'s `"prompts-text"` entry - `list`/`get`/`update` only, `identifierField: "id"`,
  `fileName: (record) => String(record.id)`. No `create`/`delete`/`deleteByBlanking`.
- Unit tests for the core namespace, the entity module (including `parsePromptsTextId`'s
  longest-prefix disambiguation), and the list/get/update fan-out.

## Keeping `PROMPT_NAMES` current (added 2026-12-14)

The cached raw OpenAPI schema (`tools/openapi/.cache/`) is gitignored and explicitly "not meant to
be read directly" (see `update-schema.ts`'s own header comment) - so rather than a test reading
that, `update-schema.ts` was extended to surface a parameter's referenced enum values into the
*committed* `reference/<group>.md` output (a new "Enums" section, e.g. `prompts.md`'s
`PromptGroupNameEnum` line) - generic, so any future entity with a hardcoded enum-backed list gets
the same check for free, not just this one.

`promptsTextEntity.test.ts`'s `PROMPT_NAMES` test reads that committed line straight out of
`tools/openapi/reference/prompts.md` and asserts it matches `PROMPT_NAMES` - so drift fails a
normal `npm test` run (locally and in CI) once someone's re-run `npm run openapi:update`, not just
a `git diff` someone has to remember to eyeball.

## `generate` support (added 2026-12-14)

Raised as "is there a safe way to get a starting point, given a brand-new tenant's unconfigured
prompts pull back nothing to show the structure?" - not solved by `deleteByBlanking` (there's
nothing to pull from an unconfigured prompt either way, blanking or not). Solved instead via
`generate`, mirroring `prompts-partials`' own `generate` handler almost exactly:

- New `"Custom Text"` type in `generate`'s `BUILT_IN_TYPES`, handled by
  `generate/entity-handlers/promptsText.ts` - prompts for a prompt (from `PROMPT_NAMES`), a
  language, a screen, and a text key, writes a **blank** placeholder (confirmed with the user: no
  pre-filled default wording - that reopens the staleness/English-only tradeoffs around the
  `customize-text-elements` doc page, deliberately parked, see below).
- **Screen is picked from a list, not typed free-text** (raised 2026-12-14: free text let you
  create a record for a screen that doesn't exist, with no hint what the real names are). Backed
  by a new `SCREEN_NAMES` const in `promptsText.ts` itself (not the entity module - generate-only
  concern, mirrors where `promptPartials.ts`'s own `PARTIAL_SCREENS`/`PARTIAL_INSERTION_POINTS`
  live) and the same OpenAPI-schema-backed drift-check pattern as `PROMPT_NAMES`. One wrinkle:
  `ScreenGroupNameEnum` actually belongs to the separate `prompts.rendering.*` endpoints'
  `screen` parameter, not to custom text at all - reused here since it's the same screen-naming
  vocabulary Auth0 uses everywhere, confirmed against custom text's own nested response keys.
- **Screen picker filtered down to the selected prompt's own screens** (raised 2026-12-14, right
  after the above shipped: offering every screen under every prompt made it easy to build a record
  the API would reject). The user found the real mapping - not in the OpenAPI schema or anywhere
  official, but in Auth0's own hosted Universal Login app's language bundle
  (`https://cdn.auth0.com/ulp/react-components/<version>/languages/prompts.json`, an unauthenticated
  but **unversioned-by-contract, undocumented internal asset** - two fetches in the same session
  landed on different version numbers, and `/latest/` 403s). Hand-copied into a new
  `SCREENS_BY_PROMPT` const in `promptsText.ts`, with a documented fallback to the full
  `SCREEN_NAMES` list for a prompt the mapping doesn't cover (`customized-consent`, confirmed
  missing from the CDN snapshot). New skill doc,
  `agents/skills/update-prompt-screens-mapping.md`, covers both this file and its sibling
  `languages/en/prompts.json` (the actual default English text, matching the real custom-text
  response shape exactly - not used anywhere yet, but it's the real source that would unblock the
  "parked" ideas below if ever revisited) - including how to re-check either by hand, since no
  automated drift-check is possible against an unversioned source the way `PROMPT_NAMES`/
  `SCREEN_NAMES` have one against the OpenAPI schema.
- **A blank text-field answer (screen, key) now re-prompts instead of aborting the whole command**
  (raised 2026-12-14) - a small `requireText` loop in `promptsText.ts`, same "keep asking until
  valid" shape `PromptSession.select` already has built in. Scoped to just this handler; sibling
  generate handlers (`customDomains.ts`, `resourceServers.ts`) have the identical abrupt-fail
  pattern but weren't part of what was raised.
- **Safety check, the one thing this entity's `generate` handler does that no other one does**:
  custom text's `PUT` replaces a whole prompt/language's text rather than merging in, so
  generating a blank scaffold for a pair the tenant already has real content for would silently
  wipe it out on the next push. Before writing a *brand-new* local record (no existing local file
  for that prompt/language yet), it makes one live, read-only `api.promptsCustomText.get()` call
  and hard-fails if anything comes back configured, pointing at `pull --file` instead. A local file
  that already exists skips this check and just merges the new key in - same reasoning as
  `prompts-partials`' own merge-not-refuse behavior.
- This is the first `generate` entity-handler that ever touches the Management API - every other
  one is purely local-file. Practically: generating a Custom Text scaffold now requires working
  M2M credentials in that tenant's `.env`, unlike every other `generate` type.
- `fetchConfiguredPromptsTextRecord` extracted out of `listPromptsTextRecords`'s own per-pair fetch
  (same 404-or-empty-body "nothing configured" check, now shared instead of duplicated) so the
  generate handler's safety check and the entity's own `list()` use the identical definition of
  "configured."

Deliberately parked, not built - discussed with the user and held off on for now:

- **Stripping Auth0's default wording from pulled custom text.** Pulling a screen you've
  customized even one key of can return *every* key for that screen, Auth0's own default copy
  included for everything you didn't touch - real "pollution" the user has hit before. The only
  source for those actual default values is `customize-text-elements` (prose/tables, English-only,
  no structured export, no automated drift-check possible the way `PROMPT_NAMES` has one via the
  OpenAPI schema) - a materially different, harder-to-maintain problem than this `generate`
  safety check, which only needed to know *whether* something's configured, never the actual
  default text. Revisit only if the user explicitly asks to pick this back up.

## Still open

- `deleteByBlanking` (deferred by decision above - revisit once this entity's been used for real).
- `validate` support, if this entity ever needs it - not built, same as most other entities' first
  pass.
