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
content as a plain string property on the record (`record[entity.codeField] = code`) - exactly
what `keywordPlaceholders.ts`'s `walk()` already recurses into for `##NAME##` resolution,
confirmed by reading it this session. A reference embedded inside an Action's `code.js` (like the
Form id above) is *not* a structured JSON field the `crossReferences: { field, refEntityName,
refMatchField }[]` shape (as drafted) can target - it's free text inside a source-code string. For
this case specifically, only a **sentinel string** marker (something a template author could write
directly in `code.js`, e.g. `api.prompt.render("##FORM_REF:Testing##")`, scanned the same
recursive-string-walk way `##NAME##` already is) can work at all - a wrapped-object marker
(`{ "$cloneRef": {...} }`) has nowhere to live inside a code string. This doesn't necessarily mean
the *entire* generic mechanism must be sentinel-based (grants' `client_id`/`audience` are still
plain structured JSON fields, where either shape would work) - but it does mean the
code-embedded-reference case needs the sentinel approach regardless, so whatever's chosen for the
field-based case should probably be the same convention rather than maintaining two parallel marker
systems.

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

- **Marker format**: leaning sentinel string, not wrapped-object - now for a concrete reason, not
  just convention-matching. The Action-renders-Form case (see "Scope broadened" above) needs a
  reference embedded inside a `code.js` string, which only a sentinel can do at all (a wrapped
  `{ "$cloneRef": {...} }` object has nowhere to live inside source text) - so at least one real
  case forces the sentinel approach regardless of what's chosen for grants' plain structured
  fields, and using the same convention for both avoids maintaining two marker systems. Still open:
  the exact delimiter. It **must not match `PLACEHOLDER_PATTERN`** (`##[A-Za-z0-9_]+##`) -
  `resolvePlaceholders` runs *before* `resolveReferences` in both `pushSingleFile`/
  `importSingleFile`, so a sentinel shaped like `##NAME##` would be caught and rejected as an unset
  env var before `resolveReferences` ever sees it. Also open: whether this reuses
  `keywordPlaceholders.ts`'s existing `walk()`/scan machinery directly (a second pattern it also
  recognizes) or needs its own, given the two now need to coexist in the same string without
  colliding.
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

## Status: plan only, not started
