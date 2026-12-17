# 010 Generate command support for prompts-partials and universal-login-template

The `generate` command (`packages/tenant-config/src/commands/generate.ts`) scaffolds new local
tenant config files from a templates directory - today that directory is **required**
(`resolveTemplatesDir` asserts it exists) and lives in a separate, privately-cloned repo
(`../auth0-templates/templates` by default, or `--dir`). Every entity type it knows about
(`Action`, `Client`, `Flow`, `Form`, `Grant`, `Solution`, `Token Exchange`, `Log Stream`) is
discovered purely by scanning that directory for subdirectories named `"<Type> > <rest of name>"`
(`templateSelection.ts`'s `getTemplateTypes`/`getTemplatesForType`) - there's no entity type with
built-in defaults that work without that directory existing at all.

The ask: `generate > Partial > Login > Content footer` (or thereabouts) should work **without**
needing `auth0-templates` checked out - built-in defaults baked into this project - and if a
templates directory happens to exist too (with its own `Partial > ...` entries, like the real
`Partial > Signup > Required fields` one that already exists there today), the two should merge.

Agent notes below are pre-implementation (2026-12-08) - decisions/open questions for whoever picks
this up (possibly the same session, after the user answers). Re-read the actual code before acting
on anything below; this isn't a spec to follow blindly.

## What's already there, that this can build on

- A real `Partial > ...` template already exists in `auth0-templates`:
  `Partial > Signup > Required fields/form-content-end.liquid` - no `metadata.json`, just one (or
  more) `<insertion-point>.liquid` files directly in the template directory. The directory's own
  name is `"<Type> > <Screen> > <Template name>"` - `getTemplatesForType` already handles this
  correctly today with zero special-casing, since it only ever splits on the first `" > "` to find
  the type and treats everything else as an opaque display label - **the existing 2-step
  Type → Template picker already produces exactly `Generate > Partial > Signup > Required fields`
  for this real template**, no 3-step Type → Screen → Insertion-point flow needed.
- `prompts-partials` (built in `009`) already defines the exact local file shape this needs to
  write into: `tenants/<tenant>/prompts-partials/<prompt>/<screen>/<insertion-point>.liquid`, plus
  a `metadata.json` holding just `{ "id": "<prompt>" }` (`entityRegistry.ts`'s `"prompts-partials"`
  entry, `nestedCodeFields`/`localEntityFiles.ts`). `readEntityRecord`'s nestedCodeFields branch
  pulls `id` **only** from `metadata.json` (never reconstructs it from the directory tree) - so
  **a generated partial must also write `metadata.json`**, unlike a plain `.liquid` drop, or
  `push` will think the record has no identifier and refuse it (there's no `create()` for this
  entity to fall back on - see `pushEntity.ts`'s `requireIdentifier`/`isExistingRecord`).
- `localEntityFiles.ts` already exports `readEntityRecord`/`writeEntityRecord`, which already know
  how to merge a new nested value into whatever's on disk for a given prompt and write back the
  right `metadata.json` + sidecar files (and clean up an emptied directory - see this session's
  prior change). Reusing these directly, rather than hand-rolling new raw `fs` calls the way every
  other `generate/entity-handlers/*.ts` does, avoids re-deriving this path convention a second time
  and gets `metadata.json` right automatically.

## Where this genuinely differs from every other `generate` entity type

Every existing handler (`actions.ts`, `clients.ts`, `flows.ts`, `forms.ts`, `grants.ts`,
`logStreams.ts`, `tokenExchangeProfiles.ts`) generates a **brand-new, standalone record** each run,
and hard-asserts the output doesn't already exist (`assert(!existsSync(outputDir/outputPath), ...)`
- never prompts to overwrite). A generated partial is different: it's one leaf
(`<screen>/<insertion-point>.liquid`) inside a record (`<prompt>/metadata.json`) that's **shared**
across every partial ever generated for that prompt - running `generate` again for
`Signup > Content footer` after already having `Signup > Required fields` locally needs to add to
`tenants/<tenant>/prompts-partials/signup/signup/`, not refuse because the directory already
exists. And overwriting a single leaf that already has content needs its own confirm, not a hard
assert, since re-running generate for an insertion point you're iterating on is a normal workflow.

## Open questions for the user

1. **Where do the built-in defaults live, and at what granularity?** A real auth0-templates
   `Partial > ...` entry can bundle several insertion-point files together under one chosen
   "template name" (e.g. `Required fields` bundles just `form-content-end.liquid`, but could bundle
   several). A built-in default, with no screen-specific content to offer, is much more naturally
   **one generic, screen-agnostic stub per insertion point** (Auth0 supports six:
   `form-content-start`, `form-content-end`, `form-footer-start`, `form-footer-end`,
   `secondary-actions-start`, `secondary-actions-end` - confirmed via `auth0-deploy-cli`'s own
   `customPartialsInsertionPoints`) - reused for whichever screen you pick, rather than 10
   prompts × 6 points of near-duplicate near-empty files. Does that match what you had in mind, or
   did you picture per-screen built-in content?
2. **What should built-in content actually contain?** A deliberately-empty file, or a short Liquid
   comment identifying the insertion point (e.g. `{% comment %} form-content-end - rendered at the
   end of the form, before the footer {% endcomment %}`) so a freshly generated file isn't a
   mysterious blank? Leaning toward the comment - it answers "I'm not sure how the files should
   look" directly without guessing at real markup, which the "Required fields" example shows is
   too presentational to generate generically anyway.
3. **Which screens get built-in defaults?** `/prompts/{prompt}/partials`'s prompt name doubles as
   the screen name for most of the fixed 10 (`login`, `login-id`, `login-password`, `signup`,
   `signup-id`, `signup-password`, `customized-consent`, `confirmation`) - those are
   straightforward. Two diverge (`login-passwordless` → screens `login-passwordless-sms-otp`/
   `login-passwordless-email-code`; `passkeys` → `passkeys-enrollment`/
   `passkeys-enrollment-local`) - start with the straightforward 8 and leave the other 2 for a
   templates-dir-only (or later) addition, or do you want all of them covered from the start?
4. **Merge precedence.** When a templates directory is also present and defines a `Partial > ...`
   entry with the *same* display name as a built-in, does the templates-dir one win (it's the more
   deliberate, hand-authored choice), or should both show up as separate, clearly-labeled picks?
   Leaning toward "templates dir overrides a same-named built-in" - simplest, and respects a
   deliberate override.
5. **Does `--dir`/the templates directory become fully optional for `generate` as a whole**, or
   only effectively optional when the chosen type happens to be `Partial`? Today
   `resolveTemplatesDir` asserts the directory exists before anything else runs, including the
   Type picker itself - that assert needs to move/soften regardless, but every other type still
   has zero built-in fallback, so picking e.g. `Action` with no templates directory present should
   still fail clearly, just later (when that type's templates turn out to be empty) rather than
   immediately at startup.
6. **Collision/overwrite behavior.** Confirmed plan (not really a question, flagging to make sure
   there's no objection): if the chosen screen/insertion-point already has local content, prompt
   `"<prompt>/<screen>/<insertion-point>.liquid already has content - overwrite?"` rather than
   hard-asserting like every other handler does, since adding to an existing prompt's partials is
   the expected repeat workflow here.

## Likely shape of the implementation, once the above is settled

- A small built-in catalog (real `.liquid` files bundled in this repo, not inline TS strings - one
  per insertion point, screen-agnostic) plus a small lookup table of which of the fixed prompt
  names get offered as "screens" for `Partial`.
- `generate.ts`'s `resolveTemplatesDir` stops asserting existence up front; template discovery
  becomes "built-in entries for any type that has them, plus whatever the templates directory (if
  present) contributes," merged per question 4 above.
- A new `generate/entity-handlers/promptPartials.ts` using `findEntityDefinition("prompts-partials")`
  + `localEntityFiles.ts`'s `readEntityRecord`/`writeEntityRecord` (reading the existing local
  record for the chosen prompt if one exists, confirming/overwriting the one leaf being generated,
  writing the merged record back) rather than hand-rolled `fs` calls - see "already there" section
  above for why.

## Answers and built, 2026-12-08

User answers to the open questions above:

1. Not even a generic stub file - **no file at all for the built-in case**. Built-in content is
   pure data (a catalog of valid screen/insertion-point names), not bytes copied from anywhere.
2. Empty file (follows from #1 once there's no content to write).
3. **All 10 prompts**, including the two divergent ones (`login-passwordless`, `passkeys`).
4. Templates-dir entry overrides a same-named built-in, as recommended.

Question 5 (whether `--dir`/the templates directory becomes optional overall, vs. only for
`Partial`) wasn't put to the user directly - resolved it the only way that made sense given #1-4:
**optional overall**. Every type but `Partial` still has zero built-in fallback, so the Type picker
always offers `Partial`, and picking anything else with no templates directory present now fails
with a clear, scoped error (`No templates directory found - "<type>" requires one.`) right where
that type is chosen, instead of before the Type picker even runs.

Built:

- **`generate/entity-handlers/promptPartials.ts`** - `PARTIAL_SCREENS` (12 entries: the 8
  straightforward prompts where the screen name equals the prompt name, plus the 2 each for
  `login-passwordless` and `passkeys`) and `PARTIAL_INSERTION_POINTS` (the 6 from
  `auth0-deploy-cli`'s own `customPartialsInsertionPoints`) are both plain in-file data, not files
  on disk - per the user's answer, there's no actual content to bundle as a real `.liquid` file for
  a built-in pick. `handlePromptPartial` prompts for a screen, then for what to generate for it -
  the merged list of the 6 built-ins (each just an empty-file write) plus any external
  `Partial > <screen label> > <name>` bundle directories matching that screen (each copies every
  real `.liquid` file the bundle directory contains, keyed by the file's own basename - the
  existing `Partial > Signup > Required fields` convention, unchanged). A same-labeled external
  entry replaces its built-in counterpart in the merged list rather than both showing up.
  Reads whatever's already local for the chosen prompt via `readEntityRecord` (falling back to
  `{ id: promptId }` on `ENOENT` - the first partial ever generated for that prompt), confirms
  before overwriting a leaf that already has content, and writes the merged record back via
  `writeEntityRecord` - so `metadata.json` and every sidecar end up exactly as `pull`/`push`
  already expect, with zero hand-rolled path logic.
- **`commands/generate.ts`** - `resolveTemplatesDir` now returns `undefined` instead of asserting,
  when the *default* location doesn't exist (an explicit `--dir` that doesn't exist still asserts -
  that's a real mistake, not "no sibling repo"). A new `BUILT_IN_TYPES` list (`["Partial"]`) is
  unioned into the Type picker's options regardless of whether a templates directory exists at
  all. Picking `"Partial"` short-circuits straight to `handlePromptPartial` before the generic
  "select a template"/`templateDir` logic every other type shares - that generic path still
  requires `templatesDir` to be defined (asserted right there, scoped to the chosen type, not up
  front) since no other type has a built-in fallback yet.
- Tests: `generate/entity-handlers/promptPartials.test.ts` - built-in empty-file creation, merging
  a new insertion point into an existing record without disturbing others already there,
  prompting before overwrite (both declined and confirmed), copying every file from a matching
  external bundle, and a same-labeled external bundle overriding its built-in counterpart.
  `generate.ts` itself stays untested, matching every other file under `commands/` - none of them
  have direct tests in this project; the logic lives in the (tested) handler instead.
- `packages/tenant-config/README.md`'s `generate` section updated.

## `universal-login-template` built-in default - built 2026-12-08

Follow-up ask in the same session: wire `generate` into `universal-login-template` too, with a
built-in default using the exact content of `auth0-templates`' own
`ULP Template > Blank/universal_login.liquid`. Much simpler than `prompts-partials` - this
entity is a plain singleton (one `body` field, no nested screens/insertion points), so there's no
3-way merge-by-screen complexity, just "pick a template, get its content."

**Correction, same day**: the bundled content was first copied from `ULP Template > Starter`
instead - the user caught this and pointed at `ULP Template > Blank` as the right source (its
content and `Starter`'s had been swapped between the two directories since the file was first
read earlier in this session, so the two paths' content isn't where it was when the "already
there" sections elsewhere in this plan describe it). The built-in option's own label in the
`generate` picker is still "Starter" (that's this project's own name for its one built-in choice,
unrelated to whichever `auth0-templates` directory its content happens to be copied from) - only
the source path/content needed fixing, not the label.

- **`generate/entity-handlers/universalLoginTemplate.liquid`** - a bundled copy of the real
  `auth0-templates` content (confirmed identical, read and copied directly from
  `/Users/joshcanhelp/Code/auth0-templates/templates/ULP Template > Blank/universal_login.liquid`
  at the time this was last corrected - re-check for drift if that file changes upstream), sitting
  next to `universalLoginTemplate.ts` and read via an `import.meta.url`-relative path (`dirname(
  fileURLToPath(import.meta.url))`), the same pattern already used elsewhere in this project for a
  module reading a sibling asset (`packages/init/src/getRepoRoot.ts`,
  `packages/app/src/routes/*/render.ts`) - safe here since this project runs via `tsx` directly
  against its own TS source (`tsconfig.json`'s `noEmit: true`, no separate compiled dist consumed
  at runtime), so the sibling `.liquid` file is always right there next to the module reading it.
  Unlike `Partial`'s built-ins (no content to bundle at all, per the user's own answer in the
  section above), there's real, sensible starter content here worth keeping as a real `.liquid`
  file rather than an inline TS string.
- **`generate/entity-handlers/universalLoginTemplate.ts`** - `findEntityDefinition(
  "universal-login-template")` + `readEntityRecord`/`writeEntityRecord`, same reuse reasoning as
  `promptPartials.ts`. An external `ULP Template > <name>` entry (the real convention already in
  use - confirmed all three real entries there, `Starter`/`Dev panel`/`Blank`, follow the same
  shape: a `universal_login.json` with `{ "template": "universal_login", "body":
  "./universal_login.liquid" }` pointing at the real content file next to it) is read via that
  same metadata-pointer convention other handlers already use for their own template type
  (`clients.ts`'s `client.json`, `flows.ts`'s `flow.json`, etc.) rather than guessing at "the first
  `.liquid` file in the directory." A same-labeled external entry overrides the built-in "Starter"
  (same precedent as `Partial`). Since this is a singleton, there's no per-leaf merge - picking a
  template when local content already exists just prompts once to overwrite the whole thing.
- **`commands/generate.ts`** - `"ULP Template"` added to `BUILT_IN_TYPES`, dispatches to
  `handleUniversalLoginTemplate` the same way `"Partial"` dispatches to `handlePromptPartial`,
  before the generic templates-dir-requiring flow.
- Tests: `generate/entity-handlers/universalLoginTemplate.test.ts` - built-in Starter content with
  no templates dir, reading an external template via its own `universal_login.json` pointer, a
  same-labeled external override, and overwrite-confirm (both declined and confirmed).
- `packages/tenant-config/README.md`'s `generate` section updated again.
