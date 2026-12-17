## Initial prompt

This plan will cover the `generate` command and the `push` command with `--import` flags, used together to create new entities in the tenant. 

- `packages/tenant-config/src/commands/generate.ts`
- `packages/tenant-config/src/commands/push.ts`

First step is to check that both `generate` and `import` can handle all the entities that this tool can work with:

- `packages/tenant-config/src/entityRegistry.ts`

Then, we need the `generate` command to be able to create a new blank entity by default, without a template being available. This should work for most entities but not ones that represent configuration objects, like tenant settings or MFA settings. Please review the entities and let me know if it's unclear which ones should get a blank option. Note also that entities - like Actions - might have specific types that affect their template - like the trigger.

Next, I'd like a prompt for the generate command to suggest importing what was created. Note that there might be unimported files to it can't just do all of them, it should only import the ones that were just created. 

Then, the import command should look for secret keys without values, like those in Action and DB scripts, it should note that no value is present and offer to create the keyword replacement values. Then, it should check for values with keyword replacements and see if there is an env var available or not. If it is not present, the CLI should note that this is the case with a list of missing vars and offer to update the env file with blank values.

Finally, let's review the flags that are currently available and suggest some potentially helpful ones, if there are any.

Please work on this in chunks and pause in between so I can review and check it into git.

---

## Agent notes

Audience: an agent resuming this work with no prior conversation history. This isn't
documentation of what exists (read the code for that) - it's the state as of this pass
(2026-12-14), the decisions made and why, what's built, and what's still open. Re-read the actual
files before acting on anything below. Built in explicit, reviewable chunks per the user's own
request above - **stop after each chunk, don't run straight through**.

**TL;DR of the whole project** (full detail in each chunk below): confirmed `generate`'s only real
gap was a template-free "blank" path for `resource-servers`/`grants`/`action-modules`/`actions`
(not `clients` - too complex) and built it, including a new trigger-first prompt for a blank
Action; made `generate` offer to import exactly what it just created
(`generate/offerToImportCreated.ts`), authenticating only if and when that's confirmed; added a
pre-flight check before any import (`importPreflight.ts`) that offers to scaffold a
`##PLACEHOLDER##` for an Action/Action Module secret with no value yet, then stubs and warns about
any `##NAME##` with no real `.env` value instead of letting the existing hard-throw crash the run;
and added `--blank`/`--skip-import` (`generate`) plus extended `--yes`/`--import` to also decline
the new secret-scaffold prompt. Every new piece of logic (`offerToImportCreated.ts`,
`importPreflight.ts`, `pendingPlaceholders.ts`) is unit-tested directly; both command files stay
thin orchestration with no test file of their own, matching this codebase's existing convention.
User tested the real CLI by hand after Chunks 1-4 landed ("OK, tested. Go ahead") before Chunk 5
was built, in addition to the automated suite.

### Chunk 1 - entity coverage audit (2026-12-14, no code)

Checked all 14 `entityRegistry.ts` entities against `generate/entity-handlers/`. 4 entities have no
generate handler at all: `settings`, `branding`, `mfa`, `triggers` - confirmed this is correct, not
a gap, since none has `create()` (each is a fixed, tenant-wide singleton or fixed/synthetic-id set,
so "generate a blank new record" doesn't apply). Every `create()`-capable entity already has a
handler. The real gap for a template-free "blank" option was 5 entities
(`clients`/`resource-servers`/`grants`/`action-modules`/`actions`) that hard-required an external
template with no fallback - **the user excluded `clients`** (a blank client needs app-type-specific
fields and this project's own callback/logout/origin URL wiring, too complex to scaffold
generically), narrowing Chunk 2 to the other 4.

### Chunk 2 - blank/no-template generate for 4 entities (2026-12-14)

- `generate/entity-handlers/resourceServers.ts`/`grants.ts`/`actionModules.ts`/`actions.ts` -
  `templateDir` is now `string | undefined` on each `handle*` function (param order changed to
  `(tenantDir, templateDir, prompts, ...)`, `tenantDir` first since it's always required); each
  branches internally when no template is given, prompting directly with no template-sourced
  defaults instead.
  - `grants.ts` gained `promptForAudience`/`readResourceServers` - blank mode prompts for the
    target API (a local `resource-servers` file by name, or free-text) instead of reading
    `audience` from a template, and names the output file `<client name>.json` (no template
    filename's own "Client Name" placeholder to substitute into).
  - `actionModules.ts` blank mode writes just `{ name }` and an empty `module.exports = {};`
    `code.js` stub.
  - `actions.ts` gained `BLANK_ACTION_TRIGGERS` (the exact trigger/version table this package's own
    Action smoke-test section documents) and `triggerHandlerName` (mechanical kebab-to-PascalCase
    `onExecute<Name>` derivation) - **verified against every real template in the `auth0-templates`
    sibling repo that has one** (post-login, pre-user-registration, custom-token-exchange,
    custom-phone-provider, event-stream, even the trickier `password-hash-migration` ->
    `onExecutePasswordHashMigration`) before trusting the mechanical rule, not assumed from general
    Auth0 docs knowledge alone.
- `commands/generate.ts` - new `BLANK_CAPABLE_TYPES` (`API`/`Grant`/`Action Module`/`Action`),
  merged into the type picker alongside `BUILT_IN_TYPES` so these 4 always appear even with no
  templates directory at all (previously they only appeared when `getTemplateTypes(templateNames)`
  found a matching external template dir - with no `auth0-templates` checkout, they were
  invisible). New `selectTemplateOrBlank` helper offers "Blank" alongside any real templates found
  for the type (no prompt at all, straight to blank, when none exist) - each of the 4 types now
  dispatches via its own early-return block, moved out of the generic
  `assert(templatesDir, ...)`-gated chain (which still gates every other type:
  `Client`/`Solution`/`Token Exchange`/`Log Stream`).
- Every existing test for these 4 handlers updated for the new argument order; new
  `grants.test.ts` added (none existed before); new "with no template (blank)" `describe` blocks
  added to all 4 handler test files, plus a new starter-generation test confirming the
  mechanically-derived trigger handler name for a hyphenated id.
- `packages/tenant-config/README.md`'s `## generate` section updated (the `--dir` bullet's
  exclusion list, a new paragraph covering all 4 blank paths).
- Verified: `npx vitest run packages/tenant-config` (646 tests), `npx tsc --noEmit -p
  packages/tenant-config`, `npx eslint packages/tenant-config/src` all clean.

### Chunk 2 follow-up - blank Action asks for trigger before name (2026-12-14, same day)

User feedback: an Action's local name is deliberately built from its trigger
(`deriveActionName`'s `[Trigger] Subname` shape, e.g. `[Post-Login] Testing`) specifically to keep
the trigger legible from the name alone when working locally - a blank Action should follow the
same convention, so the trigger prompt now runs **before** the name prompt (reversed from the
initial Chunk 2 pass), and the name prompt's own default is built from the chosen trigger:
`[<Trigger Name>] [00] Testing` (e.g. `[Post Login] [00] Testing`) - "00"/"Testing" are deliberately
generic, easy-to-rename placeholders, there's no template subname to borrow the way the template
path's own default has.

- `BLANK_ACTION_TRIGGERS` simplified to just `{id, version}` pairs (dropped the hand-written
  `label` field) - `triggerDisplayName(id)` (kebab-case -> "Title Case With Spaces", e.g.
  `"post-login"` -> `"Post Login"`) now derives both the trigger-select prompt's own label and the
  name default's bracketed segment mechanically, so the two can never drift out of sync with each
  other. `triggerHandlerName` reuses `triggerDisplayName` too (same derivation, spaces stripped) -
  same `onExecute<Name>` output as before, just no longer a separate, parallel implementation of
  the same kebab-to-PascalCase logic.
- `handleAction`'s blank branch now calls `selectBlankActionTrigger` before building `defaultName`/
  prompting for the name; the template branch is otherwise unchanged (still asks for the name
  first, default from `deriveActionName`). One consequence worth knowing: since blank mode now
  always has a real, non-empty default name (previously it had none), pressing enter with no input
  typed now accepts `[Trigger] [00] Testing` rather than hitting the old "An action name is
  required" error - same acceptance behavior the template path already had.
- Tests updated: `actions.test.ts`'s blank-mode `fakeBlankPrompts` trigger-label lookups updated
  for the new mechanically-derived labels, the old "requires a name" blank-mode test replaced with
  one confirming the suggested default is used when accepted, and a new test asserting the trigger
  prompt resolves before the name prompt is ever asked (`invocationCallOrder`).
- `packages/tenant-config/README.md`'s `Action` blank paragraph updated to describe the new
  ordering and default-name shape.
- Verified: `npx vitest run packages/tenant-config` (647 tests), typecheck, lint all clean.

### Chunk 3 - offer to import what `generate` just created (2026-12-14)

Every generate handler's return type changed from `Promise<void>` to
`Promise<CreatedRecord[]>` (`generate/offerToImportCreated.ts`'s new exported type -
`{ entity: EntityDefinition; baseFileName: string }[]`) - what it actually wrote as a *new* local
record this run, never what it merely merged into an existing one. Concretely:

- **Reports a real entry**: `actions.ts`/`actionModules.ts`/`resourceServers.ts`/`grants.ts`/
  `clients.ts`/`customDomains.ts` (one entry each - `[]` instead on a declined-overwrite/cancel
  path) and `solutions.ts` (one entry per `Action` sub-entry it wrote, `[]` for `Flow`/`Form` -
  neither has an `entityRegistry.ts` entity at all, so there's never anything for import to do
  with them).
- **Always returns `[]`**: `errorPage.ts`/`universalLoginTemplate.ts`/`promptPartials.ts`/
  `promptsText.ts` (none of these entities has `create()` - singleton, or a merge-into-existing-
  record operation) and `logStreams.ts`/`tokenExchangeProfiles.ts` (neither `log-streams` nor
  `token-exchange-profiles` has an `entityRegistry.ts` entity at all).
- `flows.ts`/`forms.ts`' own `writeFlow`/`writeForm` are unchanged (still plain `void` helpers) -
  only called internally by `solutions.ts`, which is the one that decides what's reportable.

**New `packages/tenant-config/src/generate/offerToImportCreated.ts`** - `offerToImportCreated(
tenantsRoot, tenantName, tenantDir, prompts, created, autoConfirm?)`, called once at the end of
`commands/generate.ts`'s `runGenerate` (its big `if/else if` dispatch chain was restructured to
assign into a `let created: CreatedRecord[]` instead of returning early from each branch, so this
one call always runs regardless of which type was generated). Filters `created` to entries whose
`entity.create` is defined, then per entry prompts `Import "<entity>/<file>" now?` - confirming
**lazily bootstraps** an authenticated client (`bootstrapTenant(..., { requireWriteAccess: true
})`, the same call `push`/`pull` already use) only the first time it's actually needed, reusing it
across every confirmed import in the same run, then calls `importSingleFile` (`pushEntity.ts`,
already used by `push --import`) directly for exactly that entity+file. This is the one place
`generate` gains an opt-in, only-when-confirmed Management API dependency - confirmed OK with the
user before building it; it stays entirely file-only otherwise, same as before.

**`--import`, already declared on the command but stubbed (`assert(!options.import, "...not
implemented yet.")`), is now wired to this** - `autoConfirm: true` skips every per-file confirm and
imports everything importable automatically, for scripted/non-interactive use. Description text
updated to match (was "push the generated files immediately...", now accurately describes skipping
the confirmation prompt).

Never sweeps in other, unrelated new local files the tenant might already have lying around (e.g.
from an earlier, uncommitted `generate` run) - only exactly what *this* run just created, per the
plan's own explicit scoping ("there might be unimported files [so] it can't just do all of them").

- Tests: new `generate/offerToImportCreated.test.ts` (mocks `bootstrapTenant`/`importSingleFile` -
  covers the nothing-importable no-op, mixed importable/non-importable filtering, decline-skips-
  auth, lazy single-auth-across-multiple-imports, and `autoConfirm`/`--import` bypassing every
  prompt). Every handler's own test file gained at least one assertion on its new return value
  (the written record's `{entity, baseFileName}`, or `[]` for the no-create/cancel paths) -
  `solutions.test.ts`'s existing mixed Action+Flow scan test now also confirms only the Action is
  reported.
- `packages/tenant-config/README.md`'s `## generate` section updated (`--import`'s real
  description, a new paragraph on the import-offer behavior).
- Verified: `npx vitest run packages/tenant-config` (655 tests), typecheck, lint all clean.

### Chunk 4 - import-time secret/placeholder completeness checks (2026-12-14)

Scoped to Actions/Action Modules only, per the earlier confirmed decision - DB connections have no
local-file plumbing at all today, deferred as its own, larger project.

**4a - `pendingPlaceholders.ts` (new, shared).** `cloneEntity.ts`'s `ClonedFile.placeholderNames` +
`commands/clone.ts`'s own `reportPendingPlaceholders` already stub blank `.env` entries for every
`##NAME##` a clone just copied over - extracted the actual stubbing logic (`stubMissingEnvValues`:
read existing `.env` values, add a blank line for anything not already a key, never overwrite one
that's already there) into this new module so `clone.ts` and the new import pre-flight check both
call one implementation. `clone.ts`'s own `reportPendingPlaceholders` is now just the "nothing to
report" guard + its own message, calling the shared stubber - its externally-visible behavior is
unchanged, confirmed by the full suite still passing (`cloneEntity.test.ts` wasn't touched, no
`commands/clone.ts` test exists per this codebase's "thin command layer" convention).

**New `packages/tenant-config/src/importPreflight.ts`** - the actual gap the user pointed at:
today, `keywordPlaceholders.ts`'s `resolvePlaceholders` hard-throws the instant any `##NAME##` has
no real `.env` value, with no non-throwing check beforehand - so `import` would simply crash mid-
run instead of saying clearly what's missing. Two functions:

- `offerToScaffoldBlankSecrets(prompts, tenantDir, entity, baseFileName)` - only for
  `entity.hasSecrets` entities; scans `record.secrets[]` for an entry with no value at all yet (not
  even a `##NAME##` placeholder already - `isScaffoldable` deliberately treats *any* non-empty
  string, real value or already-a-placeholder alike, as "already has something," only missing/
  `undefined`/blank counts). Prompts per entry to create a placeholder (default env var name: the
  secret's own name, uppercased/sanitized), writes `##<NAME>##` into that secret's `value` on disk.
- `checkPlaceholderEnvValues(tenantDir, tenantName, entity, baseFileName)` - re-reads the record
  (so a placeholder `offerToScaffoldBlankSecrets` just added is included), finds every `##NAME##`
  referenced, diffs against `.env` (`!env[name]` - absent key or blank value both count as
  missing, same truthiness `resolvePlaceholders` itself already checks), stubs blanks via
  `stubMissingEnvValues`, warns with the full list, and returns `false` (skip this file this run)
  rather than attempting the API call that would just hard-throw anyway.
- `runImportPreflightChecks` composes both in order, returning the final verdict.

**Wired into both import call sites** - `commands/push.ts`'s `importAllForEntityAndReport`/
`importFileAndReport` (now re-implement `importAllNewFiles`'s own loop inline via
`findNewLocalFiles`+`importSingleFile` directly, rather than delegating to that batch helper,
specifically so each file can run the pre-flight check first - `pushEntity.ts` itself stays
untouched and deliberately prompt-free, per its own existing doc comments; `tenantName` threaded
through every function in the call chain down to these two, since the warning message needs it)
and `generate/offerToImportCreated.ts` (checked right after the user confirms "import this now?",
before `bootstrapTenant` even runs - skipping it avoids authenticating for nothing when the file
turns out not to be ready).

- **Bug caught by its own test, fixed same pass**: `isScaffoldable`'s first draft had the
  already-has-a-value branch inverted (`!PLACEHOLDER_VALUE_PATTERN.test(value)` when it should've
  just been `false` for any non-empty string, placeholder or not) - caught immediately by
  `importPreflight.test.ts`'s "skips a secret that already has a real value" case failing, fixed
  before anything else touched it.
- Tests: new `pendingPlaceholders.test.ts`, new `importPreflight.test.ts` (15 cases covering both
  functions plus the composed `runImportPreflightChecks`). `generate/offerToImportCreated.test.ts`
  updated to mock `importPreflight.js` (it's about that file's own orchestration, not pre-flight
  logic - which has its own dedicated tests), plus a new case for the pre-flight-fails path.
- `packages/tenant-config/README.md`'s `## push` section gained a new paragraph on the pre-flight
  check (cross-referenced from `## generate`'s own import-offer paragraph, which already covers
  the shared mechanism).
- Verified: `npx vitest run packages/tenant-config` (675 tests), typecheck, lint all clean.

### Chunk 5 - flag review (2026-12-14)

Reviewed every flag on both commands against what Chunks 2-4 actually changed and proposed three
additions (not every conceivable flag - deliberately left out a non-interactive `--type`/per-field
flag set for `generate`, a much bigger redesign, and the pre-existing `--changed-only`/`--delete`
stubs, unrelated to this project). User picked all three; all three built:

- **`--blank` on `generate`** - `selectTemplateOrBlank` gained a `forceBlank` parameter; when true,
  returns `undefined` immediately with no prompt at all, skipping the template-vs-blank picker
  entirely for `API`/`Grant`/`Action Module`/`Action`. No effect on any other type (their dispatch
  never calls `selectTemplateOrBlank` in the first place).
- **`--skip-import` on `generate`** - the opposite of `--import`: `runGenerate` now skips the
  `offerToImportCreated` call entirely when set, asserting the two flags aren't passed together.
  **Named `--skip-import`, not the more obvious `--no-import`** - commander.js auto-negates any
  `--no-<x>` flag to toggle the *same* property an existing `--<x>` option already uses. Confirmed
  directly (a 3-line throwaway script against the installed `commander` package) that declaring
  both `--import` and `--no-import` on one command doesn't error, but silently makes `--no-import`
  indistinguishable from the default (both resolve to `{import: false}`) - exactly the "looks
  wired up, does nothing" bug that's easy to ship unnoticed. `--skip-import`/`skipImport` avoids
  commander's magic naming entirely, as its own independent property.
- **`--yes` (push) / `--import` (generate) now also decline Chunk 4's secret-placeholder-scaffold
  prompt** - `offerToScaffoldBlankSecrets`/`runImportPreflightChecks` gained an `autoDecline`
  parameter (default `false`); push's `importAllForEntityAndReport`/`importFileAndReport` pass
  their existing `skipConfirm` (`--yes`) through, and `generate/offerToImportCreated.ts` passes its
  existing `autoConfirm` (`--import`) through - no new flag needed, both already meant "don't ask
  me things, proceed non-interactively" and now cover this prompt too. Always *declines* (never
  auto-scaffolds) when skipped - there's no way to supply an env var name non-interactively, so
  "don't ask" can only mean "leave the blank secret alone," never "guess a name for it."
- Tests: new cases in `importPreflight.test.ts` (`autoDecline` on both
  `offerToScaffoldBlankSecrets` and the composed `runImportPreflightChecks`) and
  `generate/offerToImportCreated.test.ts` (`autoConfirm` passed through as `autoDecline`); the
  existing pre-flight-fails test updated for the new trailing argument. No new
  `commands/generate.ts`/`commands/push.ts` test file - neither command has one today (this
  project's established "thin command layer, tested logic layer" convention), and the new flag
  wiring itself is thin pass-through, not logic worth its own layer of tests.
- `packages/tenant-config/README.md`'s `## generate` section gained bullets for `--blank`/
  `--skip-import`; `## push`'s own pre-flight paragraph and its `--yes` `.option()` description
  both updated to name the new scope.
- Verified: `npx vitest run` (1311 tests, full repo), typecheck, lint all clean across every
  package.

## Done - all 5 chunks built

Chunks 1-5 above cover the full scope from this file's own "Initial prompt." Nothing left open
from that prompt itself - see each chunk's own notes above for anything incidentally discovered
along the way (e.g. blank-mode Actions always having a real default name now, the commander
`--no-import` naming trap in Chunk 5).

**New files, for quick reference**: `packages/tenant-config/src/generate/offerToImportCreated.ts`
(+ `.test.ts`), `packages/tenant-config/src/importPreflight.ts` (+ `.test.ts`),
`packages/tenant-config/src/pendingPlaceholders.ts` (+ `.test.ts`), and
`packages/tenant-config/src/generate/entity-handlers/grants.test.ts` (the one handler that had no
test file before this project). Every other change is to an existing file (`entityRegistry.ts`
untouched throughout - no entity shape changes were needed for any of this).