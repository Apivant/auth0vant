# Skill: keep the local Auth0 Management API reference current

## What this is

`tools/openapi/update-schema.ts` downloads Auth0's published Management API OpenAPI schema
(`https://auth0.com/docs/oas/management/v2/management-api-oas.json`, ~7MB, several hundred
operations) and derives a small, readable, committed reference from it under
`tools/openapi/reference/`:

- `reference/index.md` - every top-level operation group (`guardian`, `clients`, `actions`, ...)
  with its operation count, linking to...
- `reference/<group>.md` - one table per group: method, literal path, the SDK call chain
  (`guardian.factors.email.get`), required scope(s), summary, and a deprecation flag - plus an
  "Enums" section listing every fixed value set a path/query parameter in that group is restricted
  to (e.g. `prompts.md`'s `PromptGroupNameEnum`), when there is one.
- `reference/operations.json` - the same data in full, keyed by nothing in particular but easy to
  `jq`/grep, with every field the markdown tables summarize (plus `description`, useful when a
  summary alone isn't enough).

Run it with:

```
npm run openapi:update
```

The raw downloaded schema itself lands in `tools/openapi/.cache/` (gitignored) - it's a
regenerate-on-every-run intermediate, not something to read directly or commit. The `reference/`
output **is** committed - that's the actual payoff, and it's small enough to be (well under 1MB
across 50-ish files vs. the 7MB raw schema). Each run also deletes any group file that's no longer
generated (a group renamed, removed from the schema, or added to `EXCLUDED_GROUPS` - see below) so
stale files never linger.

## Why this exists

Figuring out the exact path, method, and required scope for an Auth0 Management API operation from
scratch tends to go one of three ways: read the installed `auth0` npm package's generated
TypeScript types (reliable for request/response *shapes*, but it's bundled SDK code, not the live
API - and this project deliberately doesn't use the SDK's own HTTP client, only its types),
`WebFetch` individual `auth0.com/docs/api/management/v2/...` pages one at a time (slow, and guessed
URL slugs 404 as often as they hit), or just try a path against a real tenant and read the error.
That last step is how this project caught two outright wrong paths while building an entity
(`/guardian/factors/email` and `/guardian/factors/phone` were both missing a `/settings` suffix)
and a deprecated-but-not-obviously-so family of endpoints - all *after* code had already been
written against the wrong assumption. Parsing the real OpenAPI schema up front would have caught
the wrong paths immediately (see "What it catches" below).

## When to use this

- **Before writing a new entity module** (a new `packages/core/src/management-api/<name>/`
  directory) - open `tools/openapi/reference/<group>.md` for the Auth0 resource area you're
  building against and read off the exact path, method, and scope for each operation you need,
  instead of guessing from doc-page slugs or reverse-engineering the SDK's `.d.ts` files by hand.
- **When an SDK call reads oddly or a guessed path 404s** - check `operations.json` for the real
  `operationId`/`description`, which often explains *why* (a deprecation notice, a "subscription
  required" caveat, a newer replacement endpoint).
- **Periodically, or when something that used to work starts 404ing/403ing unexpectedly** - Auth0
  revises this schema as their API evolves; re-run `npm run openapi:update` and diff the result
  (`git diff tools/openapi/reference/`) to see what changed.
- **When an entity module hardcodes a parameter's fixed value set locally** (e.g.
  `packages/tenant-config/src/promptsTextEntity.ts`'s `PROMPT_NAMES`, mirroring `prompts.md`'s
  `PromptGroupNameEnum`) - re-running this and diffing the group's "Enums" section is how to catch
  Auth0 adding/removing a value. Where practical, add a test that reads the committed
  `reference/<group>.md` line directly (see `promptsTextEntity.test.ts`'s own `PROMPT_NAMES` test)
  so drift fails a normal test run instead of depending on someone remembering to diff by hand.

## How to use the output

1. Figure out which top-level group your target Auth0 resource falls under - usually obvious
   (`guardian`, `clients`, `actions`), but check `reference/index.md` if not.
2. Open `reference/<group>.md`. The **SDK call** column is also the entity-module shape to mirror:
   `guardian.factors.email.get` → a `get-email-settings.ts` matching `packages/core/settings`'s own
   `get-settings.ts` pattern, with the **Path** and **Scopes** columns giving you the exact
   `requireScopes([...])` call and `path` string to use - no further verification needed for those
   two.
3. For the actual request/response field names, cross-reference
   `node_modules/auth0/dist/cjs/management/api/{requests,types}/*.d.ts` for the matching
   `Set*RequestContent`/`Get*ResponseContent` type (searchable by the same name shown in the
   OpenAPI schema's `$ref`, visible in `operations.json`) - the installed SDK's generated types
   remain the right source for *shape*, this reference is for *path/method/scope/availability*.
4. Before committing to a path this reference claims exists, especially for anything in a
   less-common group (an integration provider, a factor sub-resource), do one live pull against a
   real tenant if one's available - see "What it still won't catch."

## Entities excluded on purpose

`update-schema.ts`'s `EXCLUDED_GROUPS` constant drops operations entirely - not fetched, not
written to `reference/`, not mentioned in `index.md` - for Auth0 entities that are themselves
deprecated, so this reference never points anyone at building something new against them:

- `rules`, `rulesConfigs`, and `hooks` - all superseded by Actions.

Add a group's top-level `x-operation-group` name (see `reference/index.md` for the exact spelling)
to that same set if another entity gets deprecated the same way later.

## What it catches

Spot-checked against real work building Auth0's Guardian/MFA endpoints:

- `reference/guardian.md` lists `GET /guardian/factors/email/settings` and
  `GET /guardian/factors/phone/settings` (both with the `/settings` suffix that work initially
  omitted) and `GET /guardian/factors/duo/settings` (confirming a path that had only been
  *inferred*, not doc-verified) - all three would have been right on the first attempt.
- It correctly shows `guardian.factors.pushNotification.setFcmProvider`/`setFcmv1Provider` exist
  with no matching `get*` - confirming there's genuinely no GET for either, rather than a module
  having missed one.
- It flags several `guardian.factors.sms.*` operations as deprecated (their own description text
  says so) - though not their `factors.phone.*` siblings, which behave identically live. See below.

## What it still won't catch

- **Deprecation is not a reliable structured field.** `deprecated: true` is never set anywhere in
  the real schema (confirmed against the live file - not assumed). The only signal is a handful of
  operations whose own `description` happens to mention "deprecat..." - and even that's incomplete:
  a real tenant rejected several `factors.phone.*` calls with the exact same "deprecated feature"
  403 as their `factors.sms.*` counterparts, but only the SMS ones say so in this schema. A clean
  pull against a real, reasonably current tenant remains the only fully reliable way to confirm an
  endpoint is actually usable today, not just documented.
- **Feature-gated endpoints still 404/403 per-tenant regardless of what the schema says** - a
  third-party integration never configured, a custom domain never set up, a gated feature not
  enabled, etc. all depend on tenant-level configuration this schema has no visibility into.
- **`x-operation-group`'s type is inconsistent** (sometimes a bare string like `"actions"`,
  sometimes an array like `["guardian", "factors", "email"]`, across different operations in the
  very same file) - `update-schema.ts`'s `normalizeGroup()` already handles this, but it's worth
  knowing if you're ever parsing the raw schema by hand instead of reading the generated reference.
- **This reference doesn't replace reading the installed SDK's types** for request/response field
  names - it tells you *where* to call, not the exact shape of what you send/receive.

## Maintenance

The script (`tools/openapi/update-schema.ts`) has no dependencies beyond Node's built-in `fetch`
and `fs/promises` - nothing to keep in sync with the rest of this project's packages. If Auth0 ever
renames `x-operation-group`/`x-operation-name`/`x-release-lifecycle`, or the schema URL changes,
update the constants/field names at the top of that file; everything else (grouping, markdown
rendering, the JSON index, stale-file cleanup) is generic.
