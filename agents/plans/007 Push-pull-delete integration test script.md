**Original context**

Requested 2026-12-06, same session as project 006's Action Modules work. The user wants a shell
script that exercises push/pull/delete against a real tenant - "all the different permutations...
all at once" - but asked to pause here and move on to the next entity (tenant settings, project 008) before actually writing it. This file is the plan, not the implementation - nothing below has
been built yet.

Audience: an agent picking this up fresh. Re-read the actual command files
(`packages/tenant-config/src/commands/push.ts`, `pull.ts`, `delete.ts`) and `entityRegistry.ts`
before acting on anything below - this reflects their shape as of 2026-12-06 and will drift.

---

## Decisions already made (confirmed with the user)

- **Rate limiting**: handled - see `packages/core/src/management-api/retry.ts` and
  `AGENTS.md`'s "Rate limit handling" section. Every API call already retries a 429 with backoff,
  so this script doesn't need its own retry logic. It still has no concurrency/frequency cap
  though (nothing in this repo issues concurrent requests today) - see "Pacing" below.
- **Tenant**: `apivant-demo-00`, already switched to `tenant_type: "DELETE"` by the user
  specifically for this. It's a test tenant - "we don't have to be careful there" (the user's own
  words). No need to spin up a separate tenant or worry about this one being shared/production.
- **Local files**: fine to write real files temporarily into `tenants/apivant-demo-00/` - no need
  for a scratch/sandbox directory elsewhere. See "Git safety" below for how temporary stays
  temporary.
- **Assertion depth**: shallow. "We just need to test that the call was made and the file has an
  identifier" - not deep field-by-field validation of round-tripped content. A reasonable
  translation: command exits 0, and (for a create) the resulting local file has a non-empty
  `identifierField` value.
- **Entity scope**: "entities with an ID that we can create and delete" - i.e., every entry
  already in `entityRegistry.ts`, generically, not a hand-picked subset. Today that's `clients`,
  `actions`, `action-modules`. Explicitly **not** things like partials or email templates (the
  user's own examples) - those are singleton/non-creatable shapes and aren't in
  `entityRegistry.ts` anyway, so this falls out for free rather than needing special-casing. The
  upcoming `settings` entity (project 008) is the same story - tenant settings is a singleton (no
  id, no create/delete), so it will never belong in this script's scope either, by the same rule.

## Commands and flags in scope

Only `push`, `pull`, `delete` (the user's own scope) - not `clone`, `watch`, `generate`, `fix`,
`validate`, `report`. Flag-driven invocations only:

- `push`: `--file`, `--entity`, `--all`, `--import` (single + `--import --all`), `--yes`
- `pull`: `--file`, `--entity`, `--local`, `--all`
- `delete`: `--file`, `--entity`, `--all`, `--yes`

**Deliberately out of scope**: the bare interactive fallback (no flags) for any of the three -
scripting prompts via piped stdin answers is fragile and doesn't exercise any logic the flag-driven
paths don't already cover identically (same functions underneath, see each command file's own
`promptAndPush`/`promptAndPull`/`promptAndDelete`).

## The real complexity: `--entity`/`--all` touch every existing local file of that type

`pull --entity clients` (etc.) fetches _every_ client on the tenant and overwrites _every_ local
`clients/*.json` file, not just ones this script creates. Same for `push --entity`/`--all` in the
other direction (though push only touches files that already have an identifier - see
`pushEntity.ts`). So "only touch entities that it creates" can't be strictly true once `--entity`/
`--all` permutations are actually exercised, even though the _remote_ side stays clean (the script
only ever creates/deletes records it itself made).

The fix doesn't need to avoid `--entity`/`--all` (the user wants exactly those permutations
tested) - it needs **two** safety nets, one per side:

1. **Remote**: the script deletes every record it created, by id, explicitly - never relies on
   `delete --all`/`--entity` sweeping up test records as a side effect (that command's job is
   orphan cleanup, a different thing - see `deleteEntity.ts`'s own comment on this exact
   distinction).
2. **Local (git safety)**: before running anything, check `git status --short -- tenants/<tenant>`
   is clean and abort loudly if not (same principle as this session's standing instruction - never
   silently discard uncommitted work). After the remote cleanup above, restore the local directory
   from git (`git checkout -- tenants/<tenant>` or `git clean -fd -- tenants/<tenant>` for any new
   untracked files the script's own creates left behind) regardless of whether the script
   succeeded or failed - a trap, not a happy-path-only step. This makes the _local_ side's final
   state identical to what git already has recorded, no matter what `--entity`/`--all` touched
   along the way.

As of 2026-12-06, `git status --short -- tenants/` is clean, so this plan is viable today without
first needing to stash anyone's in-progress edits.

## Fixture shape per entity

A local file needs to exist, with no `identifierField` yet, before `push --import` can create it.
Shapes (from each entity's own schema/examples):

- **clients**: flat `clients/<Name>.json` - minimal valid body is `{ "name": "...", "app_type":
"non_interactive" }` (cheapest type - no callback/origin URL fuss, no app-type-specific
  validation findings).
- **actions**: `actions/<name>/metadata.json` + `code.js` sidecar - needs `name`,
  `supported_triggers` (e.g. `[{ "id": "post-login", "version": "v3" }]`), and `code` (written as
  the sidecar file - `localEntityFiles.ts`'s `writeEntityRecord` handles this automatically if the
  script goes through the CLI rather than hand-writing files, which it should for exactly this
  reason - see "How the script should create fixtures" below).
- **action-modules**: `action-modules/<name>/metadata.json` + `code.js` sidecar - needs `name` and
  `code`; `all_changes_published: true` to also exercise the `publishAfterWrite` hook (see project
  006).

**How the script should create fixtures**: don't hand-write JSON files directly into
`tenants/<tenant>/<entity>/` - go through `push --import` against a file the script wrote with
`cat > ... <<EOF`, which is simple enough, but a cleaner option worth considering: there's no
`generate`-equivalent for a quick "just make me a minimal valid one" shortcut today (that command
needs a template directory from the separate `auth0-templates` repo - see project 006's "generate
support deferred" note) - so writing the minimal JSON directly, then `--import`, is the pragmatic
choice, not a shortcut to improve on first.

## Naming - how "only touches what it creates" is actually enforced

Every fixture name gets a shared, unique prefix for one script run, e.g. `it-<unix-timestamp>-`.
This is what lets the script find _exactly_ its own records again for cleanup (by scanning
`tenants/<tenant>/<entity>/` for that prefix, or by keeping an in-memory list of what it created as
it goes - the latter is more robust, since a mid-run failure might leave the local directory in a
state a prefix-scan can't fully reconstruct if, say, `--import` half-succeeded).

## A reasonable step sequence (not final - a starting shape)

Run once per entity (`clients`, `actions`, `action-modules`), inside an outer loop or three
explicit blocks:

1. Write a minimal fixture file with the unique-prefixed name, no identifier field.
2. `push --tenant apivant-demo-00 --import --entity <name> --yes` - creates it. Check exit code 0
   and the resulting file (`jq` on the known path) has a non-empty `identifierField`.
3. `pull --tenant apivant-demo-00 --file <path-to-that-file>` - re-pulls just that one record
   (never `--entity`/`--all` for this step, to avoid the "touches everything" problem for what's
   meant to be a single-record check). Check exit 0 and the identifier still matches.
4. Edit one field locally (e.g. a description, or for action-modules, bump `all_changes_published`)
   and `push --tenant apivant-demo-00 --file <path>` - the update path. Check exit 0.
5. `delete --tenant apivant-demo-00 --file <path> --yes` - removes it both remotely and locally.
   Check exit 0 and the file no longer exists.

Separately, once per entity _type_ (not per fixture), to cover the batch flags without clobbering
anything that matters (steps 2-5 above already prove the single-record path works; these two just
prove the batch flags don't error, since deep-diffing "did it pull/push everything" isn't the bar
per the user's own shallow-assertion guidance):

6. `pull --tenant apivant-demo-00 --entity <name>` once, with at least one of this entity's
   fixtures still live (do this before step 5 deletes it) - confirms the batch path runs clean
   against a tenant that actually has records of that type, not just an empty one.
7. `push --tenant apivant-demo-00 --all --yes` once, near the end, as the broadest surface this
   script touches - also incidentally confirms `--all` doesn't choke on three different entity
   shapes (flat vs. codeField, `hasSecrets` or not) in the same run.

`--import --all` (import every new file at once, across every entity with one still unimported) is
worth one explicit call too, rather than assuming `--import --entity` generalizes correctly.

## Pacing

No concurrency anywhere in this script (matches the rest of the codebase - every push/pull loop is
sequential already) - but a small sleep (1-2s) between major steps is still cheap insurance beyond
what `retryOn429` already covers reactively, given this hits a shared-with-other-work tenant and
there's still no proactive concurrency/frequency cap anywhere in `api-client.ts`.

## Open questions for whoever picks this up

- Exact cleanup trap shape in bash (`trap '...' EXIT` vs. explicit cleanup calls at both the
  happy-path end and inside an error handler) - pick whichever reads clearer, not a strong
  preference either way yet.
- Whether to assert anything about the rate-limit retry actually firing (e.g. deliberately
  hammering one entity fast enough to trigger a real 429) - probably not worth the complexity/flake
  risk for a first version; the retry logic already has its own unit tests (`retry.test.ts`).
- Where the script itself should live - `scripts/integration/push-pull-delete.sh` or similar,
  nothing decided yet.
- Whether this should ever run in CI - out of scope for now (no CI exists in this repo yet
  either - see `AGENTS.md`'s own silence on this). Manual-run-only is the assumption until said
  otherwise.

## Effort estimate (carried over from the original ask, refined now)

Half a day for a solid first version covering all three entities through the step sequence above,
cleanup trap included. Rate limiting being already handled removes one piece of complexity from
the original estimate; the git-safety restore step adds a small one back.
