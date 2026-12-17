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
2. **Clone time**: for each declared cross-reference, find the SOURCE tenant's own local file for
   `refEntityName` whose `refMatchField` matches the current value, and replace the field with a
   marker encoding "entity + baseFileName" (the user's `_cloned_id` idea - exact marker shape is
   an open question, see below). If no matching local file is found (the referenced record was
   never pulled for this tenant), leave the value as-is and report it the same way a `##NAME##`
   placeholder is reported today - "this reference couldn't be resolved automatically, fix it by
   hand."
3. **Import time**: a generic resolver (not a new per-entity function) walks a record's declared
   `crossReferences`, and for any field still holding a marker, reads the corresponding entity's
   local file in the *destination* tenant directory, asserts it's already been imported (has a
   real id/identifierField, not still a marker itself - an ordering requirement, see below), and
   substitutes the real value.

## Open questions, not decided - resolve these before writing code

- **Marker format**: a wrapped value (`{ "$cloneRef": { entity: "clients", file: "My App" } }`,
  changing the field's own type) vs. a sentinel string layered onto the existing value (closer to
  `##NAME##`'s own convention, e.g. `##CLONE_REF:clients/My App##`, keeping the field a plain
  string). The sentinel approach reuses existing scanning/reporting tooling
  (`keywordPlaceholders.ts`) more directly; the wrapped-value approach is more explicit/typed but
  needs its own scan-and-report path built from scratch.
- **Ordering**: a referenced entity (`clients`) has to be imported into the destination tenant
  *before* whatever references it (`grants`) gets pushed, or the resolver has nothing to resolve
  against yet. Does `clone`/`push --import` need to actually sequence this (bigger change - some
  notion of entity dependency order), or is "resolver throws a clear error naming what's still
  unresolved, user re-runs push after importing the dependency" good enough, matching
  `resolveActionModuleReferences.ts`'s own existing assert-and-explain behavior for a missing
  module?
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
  incremental approach every other entity in this project has taken, but flag for confirmation.
- **Does this replace or sit alongside actions' own existing, working mechanism?** Actions' own
  name-based approach (strip ids on read, resolve names on write) already works and doesn't
  obviously need migrating onto a new generic mechanism just for consistency's sake - probably
  stays as-is, with the new mechanism reserved for entities that can't do the "store a name
  instead of an id" trick (because, like grants, the id-bearing field is the real, authoritative
  value the rest of the system - `readGrants.ts`, `generate/entity-handlers/grants.ts` - already
  depends on).

## Status: plan only, not started
