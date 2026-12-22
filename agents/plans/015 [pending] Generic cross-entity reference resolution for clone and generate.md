**Original prompt**

While reviewing whether the new `resource-servers`/`grants` entities (project 012) work with
`clone`, we found a real limitation: `cloneEntity.ts`'s `cloneSingleFile` strips an entity's own
`identifierField` (so a cloned record reads as "new, not yet pushed"), but has no idea that a
grant's `client_id`/`audience` are themselves *references* to other entities' records
(`clients`, `resource-servers`). Both are copied verbatim from the source tenant, so a cloned
grant points at a client/API that almost certainly doesn't exist in the destination tenant -
`push --import` fails with the API's own 400 until they're hand-edited.

This isn't actually new to grants - `actions`' `modules[]` already had the same shape of problem
(a module reference is tenant-specific) and already has a working, if entity-specific, solution
(see "Prior art" below). The user's framing: this is exactly the kind of toil this whole project
exists to remove, and it'll keep coming up for any future entity with a cross-entity reference, not
just grants. Worth designing a **generic** mechanism once, rather than hand-rolling a new one-off
per entity the way actions' did.

The user's own sketch of a solution: a marker property (something like `_cloned_id`) that clone
writes in place of a reference field's tenant-specific value - pointing at something stable like
the referenced record's own local file path - which `import` then resolves back into a real id
once the referenced record has itself been imported into the destination tenant.

As a part of this plan, we should make sure that all entities are covered by the clone command 
and are a part of this cross-referencing plan, when relevant.

---

**Agent notes (initial design sketch, 2026-12-16, before any code written)**

Audience: an agent picking this up fresh. Nothing below is decided - it's a starting sketch plus
the real prior art to build from, so the next session doesn't have to rediscover either.

## Prior art already in the codebase - read this before designing something new

- **`actions`' `modules[]` already solves the identical shape of problem**, just entity-specific
  rather than generic:
  - `packages/core/src/management-api/actions/exportFields.ts` strips `module_id`/
    `module_version_id` on every read - a local file only ever stores `{ module_name,
    module_version_number? }`. The reference is *already* tenant-portable at rest (a name, not an
    id) - no clone-time transform needed for this part.
  - `packages/tenant-config/src/resolveActionModuleReferences.ts` is `entityRegistry.ts`'s
    `"actions"` entry's `resolveReferences` hook (`EntityDefinition.resolveReferences`, called by
    `pushEntity.ts`'s `pushSingleFile`/`importSingleFile` right before every create/update) - looks
    `module_name` up against the *live destination tenant* and fills in real
    `module_id`/`module_version_id`. A missing `module_version_number` resolves to the module's
    current latest published version.
  - `cloneEntity.ts`'s `clearActionModuleVersionNumbers` (name-scoped to `entity.name ===
    "actions"`, not a generic flag - see its own comment) clears just the source tenant's
    `module_version_number` at clone time, relying on the "missing number = use latest" fallback
    above to make it correct again in the destination.
  - Net effect: actions' cross-reference problem is solved by never storing a raw id locally in
    the first place, not by a clone-time marker. `grants`/`resource-servers` can't do this the same
    way - `client_id`/`audience` are real ids/identifiers at rest by design (confirmed this
    session, see `management-api/client-grants/README.md`'s own note on why), not names.
  - **This is the design fork to resolve first**: does the generic mechanism (a) convert a
    reference field to a name-based value on read/write too (closer to actions' own shape,
    probably a bigger, more invasive change per entity), or (b) stay a thin, clone-time-only
    marker layered on top of the existing id-based fields (closer to the user's own sketch, less
    invasive, but means `resolveReferences` has two different things to resolve depending on
    whether a field is marker-wrapped or not)?
- **`cloneEntity.ts`'s existing "needs manual follow-up" UX is already exactly this shape** -
  `ClonedFile.placeholderNames` (a cloned record's `##NAME##` secret placeholders, found via
  `keywordPlaceholders.ts`'s `findPlaceholderNames`) is reported back to whatever calls
  `cloneEntity`/`cloneSingleFile`, which (per `commands/clone.ts`) prints "these need a value in
  the destination tenant's `.env`." A marker-based cross-reference could reuse this exact
  reporting shape - "these records reference something that needs importing first" - rather than
  inventing new clone-output plumbing.
- **`EntityDefinition.resolveReferences` already exists and is already wired into both push paths**
  (`pushEntity.ts`'s `pushSingleFile`/`importSingleFile`) - a generic marker-resolver would plug
  into this same hook, not a new one. Today only `"actions"` defines it.
- **`cloneEntity.ts`'s `clearArraysOnClone`/`clearArrayFields`** is the existing precedent for
  "a field needs clearing at clone time, declared on `EntityDefinition`, applied generically" -
  the shape a new `crossReferences`-style declarative field would most naturally follow, rather
  than another `entity.name === "..."` special case like actions' own version-number clear.

## Also found this session, same investigation, smaller and unrelated to reference resolution

`resource-servers`' `is_system` records (the built-in Management API/My Account API) clone with
`is_system: true` and the source tenant's own `identifier` still intact - nothing filters them out
of clone today. The resulting file isn't a reference problem, it's a "this record can never be
created, full stop" problem (`create-resource-server.ts`'s own guard, confirmed this session,
throws on import). Probably a one-line fix (skip `is_system` records in
`cloneSourceFileNames`/`cloneEntity`, or report-and-skip the same way a `##NAME##` placeholder is
reported) - worth doing alongside this work since it's the same investigation, but it's a much
smaller, independent piece; don't let it block or complicate the reference-resolution design.

**Update, same plan 012 follow-up session, 2026-12-16**: `client-grants` turned out to have the
identical `is_system` gap, found and fixed at the API layer (`create-client-grant.ts`/
`update-client-grant.ts`/`client-grants/index.ts`'s own `delete` now all refuse an `is_system`
grant outright - see plan 012's own "Built" section). Clone itself still has no `is_system`
awareness for either entity, so this one-line-ish fix now applies to **both** `resource-servers`
and `grants`, not just the former - worth doing both at once when this gets picked up.

## Scope broadened to cover generate's solution-bundling too (session, 2026-12-18)

The user's own framing, unprompted: the real problem isn't "grants/resource-servers need a
clone-time fix," it's "given multiple entities to create where some reference others, what order
do they get created in, and how does the system know what identifier goes where" - and this shows
up in **both** `clone` and `generate` (the latter's content lives in the separate
`auth0-templates` repo, confirmed this session to be pure data - folders of `metadata.json`/
`event.json`/`solution.json` with no engine, no CLI, no ordering logic of its own; the actual
generate engine is `packages/tenant-config/src/generate/` in *this* repo, which reads that content
as its source).

**Checked all four existing generate-side cross-reference resolvers this session - none of them
solve the "sibling created in this same run" case:**

- `generate/entity-handlers/actions.ts`'s module-reference picker (`selectActionModules`,
  `localActionModuleNames`) only offers already-generated local `action-modules` directories.
- `generate/entity-handlers/flows.ts`'s `resolveConnectionPlaceholder` only offers vault
  connections already written to disk (`readVaultConnections`) and asserts/fails if none exist.
- `generate/entity-handlers/forms.ts`'s `resolveFlowPlaceholders` does the identical thing for
  `flow_id` against already-written `flows`.
- `generate/entity-handlers/eventStreams.ts`'s `selectDestinationAction` is the most advanced of
  the four and the user's own pointer for this session: it offers every already-**imported** local
  Action (`readImportedActions` filters for a real `id`, not just a local file) or, if none exist,
  `createAndImportDestinationAction` scaffolds a blank Action and **imports/deploys it immediately,
  live, mid-prompt** - no marker, no deferred resolution, the dependency is just made real right
  then so its real `action_id` can be written into the event stream record being built. This is
  eager resolution, not declarative - it solves ordering by refusing to let an unresolved state
  exist even transiently.

All four share one trait: they only ever resolve against something **already real** (on disk and,
for actions/event-streams, already imported). None of them can wire a reference to a sibling
record this *same* generate run is about to create but hasn't yet - `writeFlow`/`writeForm` take
no parameter at all for "another entity created alongside this one." If a Form needs a Flow and an
Action generated together in one solution, today the user generates them one at a time in
dependency order and answers each prompt by hand.

`generate/entity-handlers/solutions.ts`'s `solution.json` manifest already half-solves the
*ordering* piece, though: `handleSolution` walks a manifest (an ordered array or ordered object) and
writes each listed entity in that declared order; `offerToImportCreated` then imports the resulting
`CreatedRecord[]` in that same order, one at a time. So "what order do several entities in one
solution get created/imported in" is already answered today by **authorial order in the
manifest** - what's missing is purely the wiring: none of `writeEntity`'s three branches
(Action/Flow/Form) sets any field to reference another entity in the same manifest.

**Correction (user caught this, 2026-12-18): the paragraph above originally claimed `solution.json`'s
listed order "is already enforced" - wrong.** Checked `generate/entity-handlers/solutions.ts`
directly: `handleSolution()` loops `manifestEntries()` in exactly whatever order the manifest
happens to list (array order, or `Object.entries` insertion order for the object form) and does
no reordering at all. Nothing stops a manifest author from listing a Form before the Flow it
depends on, and nothing would catch it. So generate's solutions path has the **identical
unenforced-ordering gap clone has**, not a solved one.

**What's actually already enforced, elsewhere, and should be reused rather than re-derived:**
`commands/push.ts`'s `orderEntitiesByDependency()` (push.ts:354-363) - its own comment: "Dependency
order across entities is exactly `ENTITY_REGISTRY`'s own registration order (today: `action-modules`
before `actions`...) - used whenever more than one entity type is being imported in the same run,
regardless of whether the user named them via repeated `--entity` flags or `--import --all` picked
them up implicitly - the user never has to know or state the order themselves." This is called by
`push --import`'s multi-entity paths, and `push --all` (non-import) gets the same ordering for free
via `localEntityFiles.ts`'s `localEntityNames()`, which also walks `ENTITY_REGISTRY` in order. So
there IS already a generic, enforced, single-source-of-truth entity-type dependency order in this
codebase - it's just `ENTITY_REGISTRY`'s own array order, and it's **not currently consulted by
`generate/entity-handlers/solutions.ts` at all**, which is the actual gap, not something to
reinvent. The fix for generate's side of this plan is probably "sort a solution's entries by
`ENTITY_REGISTRY` position before writing/importing them" (so manifest authors stop needing to get
`solution.json`'s order right by hand), not a brand new ordering mechanism.

**Current registered order confirmed this session** (`entityRegistry.ts`, by line number of each
`name:`): `clients`(289), `custom-domains`(317), `resource-servers`(352), `grants`(378),
`connections`(417), `database-connections`(454), `action-modules`(479), **`actions`(505)**,
`settings`, `pages`, `branding-ulp`, `email-templates`, `email-provider`, `phone-templates`,
`phone-provider`, `branding`, `mfa`, `attack-protection`, `prompts-partials`, `triggers`,
`prompts-text`, **`flow-vault-connections`(777)**, **`flows`(799)**, **`forms`(821)**,
`event-streams`(843). The three Flows-related entities are already in the right relative order
(vault connections -> flows -> forms, backed by explicit comments at `entityRegistry.ts:791-793`,
`:813-816`, `:835-837` about flows referencing connections and forms referencing flows) - but
**`actions` sits well before all three**, not after.

**Resolved by the user, 2026-12-18 - this is a real bug, not a misreading on either side.** The
full required chain: `clients` first (vault connections are tied to a client) -> `flow-vault-
connections` -> `flows` (a flow's `connection_id` needs the vault) -> `forms` (per the dependency
`deleteEntity.ts` already protects against) -> **`actions`** (rendering a Form from an Action
requires the Form's real id, via the Actions SDK's `api.prompt.render(formId)` - see concrete
example just below) -> `event-streams` (needs a real `action_id`) -> `token-exchange-profiles`
(not a registered entity yet, out of scope to add now, but whoever adds it later needs to slot it
in after `actions` too, for the same reason). So `ENTITY_REGISTRY`'s current position for
`actions` (505, well before the Flows trio) is simply wrong relative to this real chain and needs
to move to between `forms` (821) and `event-streams` (843) - not a hypothetical, a confirmed fix
this plan should make (or at minimum call out explicitly as a required prerequisite), since
`orderEntitiesByDependency()` (the mechanism this plan leans on reusing, see below) is only correct
if the registry order it reads is correct first.

**Concrete, already-broken example found this session, confirming the Action-renders-Form case is
real and currently unhandled:** `auth0-templates/templates/Solution > Form > Testing/Action >
Post-Login > Render Form/code.js`:
```js
exports.onExecutePostLogin = async (event, api) => {
  api.prompt.render("ap_qA6aKFymHTE5SkCU2MPvaj");
};
```
That id is the *template author's own tenant's* real Form id, hardcoded directly into the Action's
JS source - there's no placeholder syntax here at all today, so generating this solution into any
other tenant currently produces an Action that renders a Form id that doesn't exist on it. Also
confirmed: this template directory has **no `solution.json`** (the file exists but is empty), so
`handleSolution()`'s manifest-less fallback runs - plain `readdirSync` order over the subdirs
(`"Action > Post-Login > Render Form"`, `"Form > Testing"`), which sorts **alphabetically**,
putting the Action before the Form. That's exactly backwards from the required order and is a
live, present-day instance of the problem this plan exists to solve, not a constructed
hypothetical.

**This also reopens the marker-format question with a concrete constraint, not just a style
preference**: `readEntityRecord` (`localEntityFiles.ts`) loads a `codeField` entity's sidecar
content as a plain string property on the record (`record[entity.codeField] = code`) - the same
string content `keywordPlaceholders.ts`'s `walk()` recurses into for `##NAME##` resolution,
confirmed by reading it this session. A reference embedded inside an Action's `code.js` (like the
Form id above) is *not* a structured JSON field the `crossReferences: { field, refEntityName,
refMatchField }[]` shape (as drafted) can target - it's free text inside a source-code string, so
only a sentinel-string marker (not a wrapped object, which has nowhere to live inside code text)
can represent it at all.

**User's correction, same session: don't reuse/extend `##NAME##`'s own convention for this -
`##NAME##` shouldn't be treated as meaningful inside code-field/code-map content in the first
place.** Reasoning given: each tenant has its own isolated environment, so there's nothing
legitimately "dynamic" that belongs inside a committed `code.js`/custom-script/liquid file; a real
secret already has its own home (an entity's own secrets management, e.g. Actions' `secrets[]`,
populated from the JSON file, not inlined into source). Checked this session: **zero existing
`##NAME##`-style placeholders in any code sidecar file across either repo** (`code.js`, custom
database scripts, `.liquid`) - only ever appears in plain JSON fields (e.g.
`attack-protection/captcha.json`'s reCAPTCHA secret). So narrowing (or removing) `##NAME##`
resolution to JSON-field content only, excluding `codeField`/`nestedCodeFields`/`codeMapPath`
sidecars entirely, costs nothing found in either repo today - flagging as its own small, separate
cleanup item (same weight as the `is_system` clone gap and the `actions` registry-position fix
above), not something to bundle invisibly into the cross-reference work. The entities with a code
sidecar today, for whoever picks this up: `action-modules`/`actions` (`code`), `database-connections`
(`codeMapPath: ["options", "customScripts"]`), `pages` (`html`), `branding-ulp`/`email-templates`/
`phone-templates` (`body`), `prompts-partials` (`nestedCodeFields`).

**The new cross-reference marker gets its own, distinct sentinel family instead: `$$NAME$$`
(double-dollar), the user's own suggestion.** Deliberately not `##NAME##`-shaped, so the two never
need to coexist or be told apart in the same scan, and specifically chosen to **not collide with
Terraform's own `${...}` interpolation syntax** - relevant because this same tenant content already
has a Terraform-generation path elsewhere in this project (plan 002), so anything written into a
record (JSON field or code sidecar alike) needs to stay inert to HCL's own templating. `$$...$$`
(no curly braces) doesn't match `${...}` (dollar + curly brace) under any reasonable reading, so
this is safe. This marker is now the *only* thing a code sidecar should ever need resolved - no
secrets, no other "dynamic" values live there per the correction above, just a cross-entity
reference like `api.prompt.render("$$REF:forms:Testing$$")`.

Separately, the live-vs-local-file resolver question from the original design fork still stands on
its own merits regardless of this ordering correction: a plain live-tenant lookup by `refMatchField`
(`resolveActionModuleReferences.ts`'s existing approach) still resolves both clone's cross-tenant
case and generate's same-batch sibling case *once the referenced entity has actually been
imported* - that part isn't in question. What this correction changes is only the "when has it
definitely already been imported" guarantee - that now needs to come from reusing
`orderEntitiesByDependency()`/registry order (clone and generate alike), not from assuming manifest
order is self-enforcing.

One implication worth carrying into the marker format question below: since generate's sibling
case has no "source tenant local file" to point at (the thing being referenced doesn't exist until
this very run creates it), the marker only needs to carry **entity name + the match value itself**
(e.g. the Action's chosen name), not a file path. Clone can use the identical shape - it already
knows the matched source record's `refMatchField` value directly, a file path was never actually
required.

## Rough shape of a possible design (strawman, not a decision)

1. New optional `EntityDefinition` field, something like:
   ```ts
   crossReferences?: {
     field: string; // e.g. "client_id", "audience"
     refEntityName: string; // e.g. "clients", "resource-servers"
     refMatchField?: string; // what the value matches on the referenced record -
                              // defaults to that entity's own identifierField;
                              // grants' "audience" would need "identifier" here instead,
                              // since a resource server's id and its audience are different
                              // fields entirely.
   }[];
   ```
2. **Clone/generate write time**: for each declared cross-reference, find the matching record (the
   SOURCE tenant's own local file for clone; the sibling entity's own declared name for generate,
   known before it's created) and replace the field with a marker encoding "entity +
   `refMatchField` value" (the user's `_cloned_id` idea, simplified - no file path needed, see
   "Scope broadened" above). If clone can't find a matching local file (the referenced record was
   never pulled for this tenant), leave the value as-is and report it the same way a `##NAME##`
   placeholder is reported today - "this reference couldn't be resolved automatically, fix it by
   hand."
3. **Import time**: a generic resolver (not a new per-entity function, plugged into the existing
   `EntityDefinition.resolveReferences` hook already wired into `pushSingleFile`/`importSingleFile`)
   walks a record's declared `crossReferences`, and for any field still holding a marker, queries
   the *live destination tenant* for a record of `refEntityName` whose `refMatchField` matches the
   marker's value - same approach `resolveActionModuleReferences.ts` already uses for modules, not
   a read of a local file - and substitutes the real id. A referenced entity that was declined/not
   yet imported fails this lookup with a clear "doesn't exist yet, import it first" error, matching
   that same existing precedent.

## Open questions, not decided - resolve these before writing code

- **Marker format**: mostly decided this session (see "Scope broadened" above) - a sentinel string
  shaped `$$...$$` (the user's own suggestion), a deliberately distinct family from `##NAME##`
  rather than an extension of it, and confirmed to not collide with Terraform's own `${...}`
  interpolation syntax (this content also feeds a Terraform-generation path, plan 002). This also
  sidesteps the `PLACEHOLDER_PATTERN` collision risk noted earlier (`resolvePlaceholders` running
  before `resolveReferences`) for free, since `$$...$$` was never a `##NAME##` shape to begin with.
  Still open: (1) the exact internal encoding between the delimiters - something like
  `$$REF:refEntityName:matchValue$$`, but the separator choice (`:` vs. something else) needs
  checking against real `matchValue`s that might contain a colon themselves (e.g. a resource
  server's `identifier`, often a URL); (2) whether this gets its own small scanner module
  (mirroring `keywordPlaceholders.ts`'s shape but a separate file, now that `##NAME##` itself is
  being narrowed to JSON-field-only - see the correction above) or lives inside the
  `crossReferences`-resolution code directly without a shared scanning utility at all.
- **Ordering**: not resolved for either flow, corrected this session (see "Scope broadened" above
  for the full story - the earlier draft of this plan wrongly assumed `solution.json`'s manifest
  order was self-enforcing; it isn't). What already exists and should likely be reused for both:
  `push.ts`'s `orderEntitiesByDependency()`, which sorts any set of entity types by their
  `ENTITY_REGISTRY` registration order - the one place in this codebase a cross-entity-type
  dependency order is actually enforced today, for `push --import`'s multi-entity paths. Concretely
  still open: (1) should `generate/entity-handlers/solutions.ts`'s `handleSolution()` sort its
  manifest entries by this same registry order before writing/importing them, instead of trusting
  `solution.json`'s own listed order - this looks like the actual fix for generate's half of the
  gap; (2) does `cloneEntity`/`push --import` need anything *beyond* registry order for clone (it
  has no manifest to reorder, but cloning/importing multiple entity types together could reuse
  `orderEntitiesByDependency()` the same way push already does), or is per-field
  assert-and-explain (matching `resolveActionModuleReferences.ts`'s existing behavior) enough once
  registry order is respected; (3) **resolved**, not open anymore - `actions` needs to move in
  `ENTITY_REGISTRY` to between `forms` and `event-streams` (confirmed by the user, see "Scope
  broadened" above for the full chain and the concrete `render(formId)` example proving it's a real
  bug today, not hypothetical). Moving it is a prerequisite for `orderEntitiesByDependency()` to
  produce a correct order for anything touching Actions+Forms together, and is a bigger, more
  central edit than anything else in this plan - worth doing as its own small, isolated fix early,
  the same way the `is_system` clone gap above is called out as independent, rather than bundled
  invisibly into the cross-reference work itself.
- **Does a Flow/Form's own `writeFlow`/`writeForm` need a new parameter for "other entities this
  solution is also creating," or does declaring `crossReferences` on Flow/Form's own
  `EntityDefinition` (consumed generically by the same resolver, post-write, not something
  `writeFlow`/`writeForm` need to know about at all) cover it without touching those functions?
  Leaning toward the latter, consistent with keeping the marker-write step generic rather than
  per-entity, but `solutions.ts`'s `writeEntity` would need to know which sibling's name to encode
  into the marker - needs a concrete look at `solution.json`'s manifest shape once this is
  designed, not assumed here.
- **`refMatchField` correctness**: confirm, per entity, which field on the *referenced* record a
  given cross-reference field actually matches - not always the referenced entity's own
  `identifierField`. `grants.audience` matches a resource server's `identifier`, not its `id`.
  Get this wrong and the resolver silently points at nothing or the wrong record.
  Audience fields may also be derived to match the destination tenant's domain rather than cloned
  from source directly - a resource server's `identifier` for a *first-party* API an app depends
  on might need to change between tenants entirely (not just be looked up), so there may be a
  narrower sub-case: audiences that are a known-shape derived value (e.g. the Management API's
  own `https://<domain>/api/v2/`) vs. an arbitrary custom API identifier that genuinely has no
  destination-tenant equivalent to resolve against at all.
- **Scope of the first real implementation**: build the generic mechanism against `grants`
  (`client_id` → `clients`, `audience` → `resource-servers`) as the proving case, with the
  declarative shape designed to generalize - or design it fully generic from the start and prove
  it against two unrelated entities at once? Leaning toward "prove it on grants first," same
  incremental approach every other entity in this project has taken, but flag for confirmation. Now
  that scope explicitly includes generate's solution-bundling too (see "Scope broadened" above),
  also decide whether wiring an actual Flow/Form/Action sibling reference in `solutions.ts` ships in
  this same pass as a second proving case, or whether this plan ships the generic mechanism (proven
  on grants/clone alone) and a follow-up plan wires it into `solutions.ts` once it exists.
- **Does this replace or sit alongside actions' own existing, working mechanism?** Actions' own
  name-based approach (strip ids on read, resolve names on write) already works and doesn't
  obviously need migrating onto a new generic mechanism just for consistency's sake - probably
  stays as-is, with the new mechanism reserved for entities that can't do the "store a name
  instead of an id" trick (because, like grants, the id-bearing field is the real, authoritative
  value the rest of the system - `readGrants.ts`, `generate/entity-handlers/grants.ts` - already
  depends on).

## An alternative idea, raised but not built: declarative needs in solution.json

User's own idea, 2026-12-18, floated while reviewing the build below: instead of (or alongside) a
template embedding a bare cross-reference marker and leaving resolution entirely to import time,
`solution.json` could declare what an entry *needs* up front - either pointing at something
specific, or saying "I need something of this shape - select from existing or create one in this
shape." Recorded here for a future session, not built: what actually got built (see "Built" below)
turned out not to need this for the Forms/Flows/Actions proving case, since deferring resolution
entirely to import time (a live-tenant lookup, same as actions' own modules[]) already covers both
"combined in a solution" and "generated alone" with no solution.json schema change and no
generate-time prompting at all. This idea would matter more for a case this session's build doesn't
cover - e.g. a solution that wants to offer "pick an existing Client or create a new one" as an
explicit, generate-time choice (closer to event-streams.ts's own `selectDestinationAction`) rather
than silently deferring to whatever exists when the record is later imported.

**Concrete example the user gave, 2026-12-18 (second session):** a `Solution` saying "needs an M2M
client with a Management API grant that includes scope X" as a *requirement* - shape-based, not a
specific named template - and letting the person generating it either pick an existing Client+Grant
combination on their tenant that already satisfies it, or have the generator create a new one (a
`Client` + `Grant`, wired together) on the spot. This is a bigger step up from this plan's own
marker mechanism: a marker still names one specific sibling by name; this wants to name a *shape*
("an M2M client with this scope on this API") and search/offer/create against it. Two real,
already-working pieces in `auth0-templates`/`handleGrant` this would build on rather than start
from scratch: `Grant > Management API > User Management`'s own template (audience already uses
`{{TENANT_DOMAIN}}` for the Management API's known shape) and `handleGrant`'s own
already-imported-client picker - what's missing is `Grant`/`Client` ever being part of a `Solution`
at all (`solutions.ts`'s `writeEntity` only knows `Action`/`Flow`/`Form` today), plus the actual
shape-matching/offer-or-create logic. Documented in `auth0-templates/README.md`'s own "Known gaps /
ideas for later" section too, since a template author would hit this same gap from that side. Not
designed in any more detail than this - flagging for a future session, not this one.

**Built the same session - first attempt rejected by the user, rebuilt correctly on the second
attempt. See "Built, part 2, attempt 1" and "attempt 2" below - read both, the rejection is as
informative as the fix.**

## Built (2026-12-18)

Prototyped and proven end-to-end against `auth0-templates`' own
`Solution > Form > Email OTP Verification` (an Action, three Flows, and a Form - the user's own
suggested proving case, chosen over grants/resource-servers since it's a live, already-broken
example touching both the "combined in a solution" and "generated alone" requirements at once).
**Grants/resource-servers and clone are still not done** - see "Not built yet" below.

- **`entityRegistry.ts`**: moved `actions` to between `forms` and `event-streams` (previously sat
  before `flow-vault-connections`/`flows`/`forms` entirely - a real, confirmed bug, not a style
  preference; see "Scope broadened" above for the concrete `api.prompt.render(formId)` example that
  depends on the fix). Added `EntityDefinition.referenceMatchField` (defaults to `identifierField`
  when unset), set to `"name"` on `forms`, `flows`, and `flow-vault-connections` - the field a
  cross-reference marker matches against when one of these is the entity being pointed at.
- **`crossReferenceMarkers.ts`** (new): the `$$<entityName>:<matchValue>$$` sentinel the user
  proposed, deliberately a different family from `##NAME##` (not an extension of it - see that
  file's own comment for why, and the correction below) and confirmed not to collide with
  Terraform's `${...}` syntax. `buildCrossReferenceMarker`/`findCrossReferences`/
  `resolveCrossReferenceMarkers` - a self-describing marker needs no per-field declaration to know
  what entity it points at, unlike the `crossReferences: { field, refEntityName, refMatchField }[]`
  EntityDefinition shape sketched in "Rough shape" above, which turned out to be unnecessary for
  this proving case (still potentially relevant for clone - see "Not built yet").
- **`resolveCrossReferences.ts`** (new): the generic resolver - finds every marker in a record
  (JSON field or code-sidecar string alike), looks up `refEntityName` in `ENTITY_REGISTRY`, queries
  the *live destination tenant* (`entity.list(api)`) for a record whose `referenceMatchField` (or
  `identifierField`) matches, substitutes the real id. Same "query live, not a local file" approach
  `resolveActionModuleReferences.ts` already uses for modules - deliberately not the
  read-the-destination-local-file approach floated earlier in this plan, since querying live works
  uniformly for clone's cross-tenant case, generate's "pick an existing record" case, and generate's
  same-batch-sibling case, provided the referenced entity is imported before the referencing one -
  which `orderEntitiesByDependency`/`ENTITY_REGISTRY` order already guarantees for push/import, and
  which `solutions.ts`'s own fix (next item) now guarantees for generate too. Wired into
  `pushEntity.ts`'s `pushSingleFile`/`importSingleFile`, unconditionally, for every entity, right
  after each entity's own `resolveReferences` (if it has one) - a no-op for the overwhelming
  majority of records, which carry no marker.
- **`generate/entity-handlers/solutions.ts`**: `handleSolution()` now sorts a manifest's entries (or
  the no-manifest directory-listing fallback) by `ENTITY_REGISTRY` position before writing/importing
  them, instead of trusting `solution.json`'s own listed order or (worse) `readdirSync`'s
  alphabetical fallback order. Confirmed this was a live bug, not hypothetical:
  `Solution > Form > Testing` has no `solution.json` at all, and alphabetical order puts its Action
  before its Form - backwards. New regression test in `solutions.test.ts` reproduces
  `Solution > Form > Email OTP Verification`'s own manifest (Action listed first, then three Flows,
  then the Form - also backwards) and asserts the corrected order.
- **`generate/entity-handlers/forms.ts`/`flows.ts`**: `resolveFlowPlaceholders`/
  `resolveConnectionPlaceholder` broadened to offer a local Flow/Vault-Connection file even when it
  has no real id yet (a same-batch sibling, or just not yet imported for any other reason) - not
  just already-imported ones, which is all they accepted before. Substitutes a real id when one
  exists, a cross-reference marker when it doesn't - previously this asserted/failed outright
  ("no local flows exist yet") whenever every candidate was unimported, which is exactly the state
  a solution's own Flows are in immediately after `solutions.ts` writes them and before anyone
  imports them.
- **`auth0-templates`**: migrated
  `Action > Post-Login > Render Email Verification Form/code.js`'s existing, totally inert
  `%%FORM:Email OTP Verification%%` placeholder (confirmed zero engine support anywhere for the
  `%%...%%` convention - this is what the user meant by "that placeholder was how this was handled
  originally") to `$$forms:Email Verification with OTP$$` (also fixing a pre-existing name mismatch -
  the old placeholder said "Email OTP Verification," the Form's real directory name is
  "Email Verification with OTP"). No change needed to `actions.ts`'s own `writeAction` - it already
  copies a template's `code.js` byte-for-byte with no scanning, so the marker passes straight
  through to the local file untouched, for both the solution and standalone-generate paths equally,
  and is only ever resolved once, generically, at import time.
- **Why "combined in a solution" and "generated alone" needed no separate code paths**: resolution
  is deferred entirely to import time and is driven purely by the marker's own self-describing
  content - generate itself never tries to resolve a marker, whether the record came from a
  solution run or a standalone `generate` invocation. The only thing that differs between the two is
  whether a matching local file happens to exist yet, which `resolveCrossReferences` doesn't care
  about at all (it only ever looks at the live tenant). This fell out of the design rather than
  being deliberately engineered for - worth flagging for whoever extends this to clone/grants, since
  it may not hold there the same way (clone's write-time marker-ification step, unlike generate's
  template-authored one, needs the `crossReferences`-style per-entity declaration this proving case
  didn't need).
- **Verification**: full `tenant-config` suite (92 files / 874 tests), typecheck, and lint all pass.
  New tests: `crossReferenceMarkers.test.ts`, `resolveCrossReferences.test.ts`, plus new cases in
  `solutions.test.ts` covering the dependency-order fix (including the real Email OTP Verification
  manifest shape). Not run against a live tenant - no credentials available this session: a full
  `generate`/`push --import` dry run against a real Auth0 tenant is still worth doing before calling
  this production-ready.

## Built, part 2, attempt 1 (2026-12-18, same day) - rejected, see attempt 2 below

The user's own idea from the "alternative idea" section above, picked up the same session once the
Forms/Flows/Actions proving case landed: "needs an M2M client with a Management API grant that
includes scope X" as a declarative requirement, not a specific named template - "let's go for it."

Built a new `generate/entity-handlers/requirements.ts`: a single `"Requirement > ..."` manifest
entry, dispatched by its own declared `type` (only `"m2m-grant"`), that owned BOTH matching an
existing M2M client+grant pair AND creating a new Client+Grant pair together if nothing matched.

**Rejected by the user immediately after review**: "I'm not sure this is right. I think each
component needs to be defined as a specific entity, with a fallback shape... I don't want to create
a whole new thing that combines primitives." The combined `"Requirement > ..."` type was exactly
that - a new, synthetic concept bundling Client+Grant together, instead of Client and Grant each
independently knowing how to resolve themselves. Deleted `requirements.ts` and its test entirely,
along with the `SolutionEntryOptions extends RequirementOptions` / `"Requirement"` dispatch branch
in `solutions.ts` - see attempt 2 for what replaced it. Recording this here, not just overwriting
it, because the distinction (one combined type vs. two self-resolving entities) is the actual
design lesson, not an implementation detail - a future similar case should default to "extend the
existing entities" before reaching for a new combined concept.

## Built, part 2, attempt 2 (2026-12-18, same session): `matchExisting`/`forClient`

The corrected design, per the user's own spec: "there should be a client of type m2m. If there is
not one in the tenant, create a new one (using an existing template). Then there is a grant for
that client with certain scopes for the Management API. If that doesn't exist, then create that
(using an existing template)." Each of `Client` and `Grant` stays its own `writeEntity` branch in
`solutions.ts`, each independently capable of "match an existing one of this shape, else fall back
to creating one from this same entry's own named template" - no new entity type, no new vocabulary
of "shapes" declared separately from the template itself.

- **`generate/entity-handlers/clients.ts`**: new `resolveOrCreateClient(templateDir, tenantDir,
  name, prompts)` - reads the entry's own `client.json` template, checks already-imported local
  clients for one of the same "type" (`app_type` exact match when the template declares one,
  `grant_types` - every one the template declares must be present, candidate may have more), offers
  a match or creates one via the existing `writeClient`. The match *shape* comes from the template
  itself, not a separately-authored criteria block in `solution.json` - avoids a second place the
  same information could drift out of sync. Returns a `ResolvedClient` (`{ name, client_id? }`,
  `client_id` absent for a freshly-created one) for a paired Grant entry to consume.
- **`generate/entity-handlers/grants.ts`**: new `resolveOrCreateGrantForClient(templateDir,
  tenantDir, client: ResolvedClient, tenantDomain, prompts)` - reads the Grant entry's own template
  (audience/scope, `{{TENANT_DOMAIN}}` substituted the normal way), checks local grants for the
  *given* client already covering that audience/scope, offers a match or writes a new grant
  pointing at the resolved client (its real `client_id`, or a `$$clients:<name>$$` marker if it was
  just created and has none yet). Deliberately not reusing `handleGrant`'s own interactive
  client-picker/scope-trimming prompts - this path already knows which client it's for and which
  scope the template wants, nothing to ask.
- **`generate/entity-handlers/solutions.ts`**: `writeEntity` gained a `resolvedClients: Map<string,
  ResolvedClient>` parameter, threaded through both call sites in `handleSolution` - a Client entry
  with `matchExisting: true` resolves itself and records its result there, keyed by its own manifest
  entry name; a Grant entry with `matchExisting: true` requires `forClient` (asserts clearly if
  missing, or if it names a Client entry that doesn't exist/hasn't resolved yet) and looks its
  client up in that same map. `Client` sorting before `Grant` in `SOLUTION_ENTITY_NAMES` is what
  guarantees the Client is always resolved by the time its Grant's turn comes. A Client/Grant entry
  *without* `matchExisting` behaves exactly as before (plain `writeClient`/`handleGrant`) - this is
  additive, not a behavior change for existing manifests.
- **`entityRegistry.ts`**: `clients.referenceMatchField: "name"` - carried over unchanged from
  attempt 1, still needed for the same reason (a cross-reference marker to a not-yet-imported
  client has nothing else to match by), with the same known, accepted name-uniqueness caveat.
- **Free regression fix, also carried over from attempt 1**: `auth0-templates`' own
  `Solution > Generate users for backend testing` lists a `Client > Web Application (embedded)` +
  `Grant > Management API > User Management` pair (plain, no `matchExisting`) and generated nothing
  at all before `Client`/`Grant` existed as `writeEntity` branches. Still fixed, independent of
  which design attempt added the branches.
- **`auth0-templates/README.md`**: the `Requirement` subsection replaced with
  `matchExisting`/`forClient`, including a short note on why the combined-type attempt was
  rejected (so a template author reads the same lesson, not just the current mechanism). "Known
  gaps" updated to reference the final design, not the rejected one.
- **Verification**: full `tenant-config` suite (92 files / 891 tests - one fewer file than attempt 1
  since `requirements.test.ts` is gone), typecheck, and lint all pass. New tests:
  `resolveOrCreateClient` cases in `clients.test.ts` (match-and-use, shape-mismatch-so-create,
  nothing-local-so-create-without-asking, explicit-create-over-a-match),
  `resolveOrCreateGrantForClient` cases in `grants.test.ts` (match-and-use, decline-and-create,
  scope-mismatch-so-create, not-yet-imported-client-skips-matching-entirely), and
  `solutions.test.ts` cases covering the Client-then-Grant pairing itself (including both forClient
  error cases). Not run against a live tenant - same caveat as part 1 above.

## Not built yet

- **Grants/resource-servers + clone** - the original proving case this plan started from
  (`client_id`/`audience` pointing at `clients`/`resource-servers`) is untouched. The generic pieces
  (`crossReferenceMarkers.ts`/`resolveCrossReferences.ts`) should cover import-time resolution for
  these too (`clients.referenceMatchField` is now set - see "Built, part 2" above;
  `resource-servers` still needs one, likely `identifier`, with the known-shape-vs-custom-audience
  sub-case flagged earlier) - what's still missing is clone's own *write-time* marker-ification step
  (there's no template authoring a marker by hand for clone's case the way there is for generate's -
  clone has to invent one from a plain id field it finds), which is where the
  `crossReferences: { field, refEntityName }[]` declarative `EntityDefinition` field from
  "Rough shape" above still looks needed, not yet added.
- **The `is_system` clone gap** (resource-servers/grants cloning a built-in record that can never be
  created) - still open, independent of everything above, flagged twice already in this plan.
- **`matchExisting` is Client/Grant-only** - nothing else in `solutions.ts` supports it; could
  generalize to other entity types later if a similar need comes up, not attempted here (keeping
  scope to what was actually asked for, per the same "don't build a new combined thing" lesson).
- **A live-tenant smoke test** of any built feature's full `generate` -> `push --import` path -
  everything above is unit-tested, nothing has been run against a real Auth0 tenant yet.

## `auth0-templates` content audit (2026-12-18, same session)

After "Built, part 2, attempt 2" landed, the user asked to adjust the existing templates to fit the
new shape and "make sure they all make sense" - not just the one Client+Grant case, but a broader
pass. Found and fixed, all in `auth0-templates` (not this repo):

- **`Solution > Generate users for backend testing`** is now the real-world `matchExisting`/
  `forClient` example: its `Client > Web Application (embedded)` entry gained `matchExisting: true`,
  its `Grant > Management API > User Management` entry gained `matchExisting: true` +
  `forClient: "Client > Web Application (embedded)"`. Also fixed a real, independent bug found along
  the way: that Client's own `client.json` was missing `client_credentials` from `grant_types`, even
  though the Solution's own README says it needs both - without that fix, `matchExisting`'s shape
  check could never have matched anything. **Known tradeoff, called out in that Solution's own
  README**: `resolveOrCreateGrantForClient` has no equivalent to `handleGrant`'s own interactive
  create:users/delete:users scope-trim prompt, so generating this Solution now always grants the
  template's full scope verbatim - narrowing it means editing the generated grant file by hand
  afterward, not answering a prompt before. Judgment call, not re-confirmed with the user before
  making it - flagging here in case they'd rather have kept the prompt and skipped matchExisting
  on the Grant specifically (the Client half doesn't have this tradeoff).
- **A second, real, already-broken solution found**: `Solution > Form > Change Email with
  Verification`'s own `solution.json` referenced `"Flow > Verify OTP & Update User"` - a directory
  that doesn't exist at all (`existsSync` would have failed this entire Solution's generation
  outright). The repo had two similarly-named real directories -
  `Flow > Verify OTP & Update User Email` (an orphaned, buggy duplicate - its own boolean condition
  referenced `actions.verify_otp.valid`, which doesn't match its own action's real id
  `verify_otp_for_email_change` - confirmed unreferenced by anything else in the repo) and
  `Flow > Verify OTP & Update User Email Verified` (the correct, bug-fixed one, already proven by
  the Email OTP Verification solution). Pointed the manifest at the correct one and deleted the
  orphaned duplicate.
- **The same `%%FORM:...%%`-style ad hoc placeholder bug, found in three more Actions** beyond the
  one already fixed in "Built" above (`Render Change Email Form`, migrated to
  `$$forms:Change Email with Verification$$` this round) - a broader audit for the *general* shape
  of this bug (any Action hardcoding a real `ap_...` form id instead of a marker) turned up three
  more, all now migrated: `Solution > Form > Testing` (`$$forms:Testing$$`),
  `Solution > Form > Progressive Profiling` (`$$forms:Profile Update$$`), and
  `Solution > MFA Management`'s `[MFA01] Set MFA - Step 2` (`$$forms:Delete MFA$$`, confirmed by its
  own log message "Rendering delete MFA form").
- **One left deliberately unfixed**: `Solution > ULP > Terms and Conditions`'s own
  `Action > Pre-Registration > T&C Required` has the identical hardcoded-form-id shape
  (`api.prompt.render("ap_8n6SRpVXLhLi6aYLqkugxb")`), but there's no Terms & Conditions `Form > ...`
  template anywhere in the repo to point a marker at - a genuine missing-content gap, not a
  convention mismatch, so left as-is rather than fabricating a marker with nothing real behind it.
  Documented in `auth0-templates/README.md`'s own "Known gaps" section.
- A couple of cosmetic `flow_id` hint-text mismatches (casing, and the same
  "Verify OTP & Update User" vs. "...Email Verified" naming drift) fixed in both
  `Form > Change Email with Verification/form.json` and `Form > Email Verification with
  OTP/form.json` - never broke anything (resolved via interactive prompt either way), just
  confusing to read.
- **Six of the nine Solutions in the repo use a different, already-supported packaging convention**
  - no `solution.json` at all, instead nesting their own private `Action > .../Flow > .../Form > ...`
  copies directly inside the Solution's own directory (`handleSolution`'s own no-manifest
  subdirectory-scan fallback, already fixed for ordering in "Built" above). Confirmed none of these
  six have any `Client`/`Grant` content, so `matchExisting`/`forClient` doesn't apply to any of them
  - nothing to change there.

## Status: partially built (generate's Forms/Flows/Actions proving case, and Client/Grant
`matchExisting`/`forClient` pairing) - grants/resource-servers and clone not started
