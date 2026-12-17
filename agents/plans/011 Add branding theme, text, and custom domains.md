Previous plans for adding entities that might have good information for this:

- /Users/joshcanhelp/Code/auth0-config-demo-modules/agents/plans/010 Generate command support for prompts-partials.md
- /Users/joshcanhelp/Code/auth0-config-demo-modules/agents/plans/009 Add universal login template and partials.md
- /Users/joshcanhelp/Code/auth0-config-demo-modules/agents/plans/008 Add tenant settings entity.md
- /Users/joshcanhelp/Code/auth0-config-demo-modules/agents/plans/006 Add all API entities.md

We're going to be adding functionality for:

- Custom domains: `tools/openapi/reference/customDomains.md`
- Branding themes: `tools/openapi/reference/branding.md` -> themes
- Custom text: `tools/openapi/reference/prompts.md` -> custom text

Potentially relevant deployment logic may be in the following Deploy CLI files:

- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/customDomains.ts`
- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/prompts.ts`
- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/themes.ts`

Please ask if there are any non-standard deployment patterns in the deploy CLI before moving forward.

As a part of this, errors from the Management API call should be caught and shown to the user, including the message, status, and any data. Currently those are shown as call stacks, which isn't all the helpful.

---

**Agent notes (review pass, 2026-12-08, before any code written)**

Audience: an agent resuming this with no prior conversation history. This isn't documentation of
what exists yet (nothing in this plan is built) - it's what the review found and the open decisions
it surfaced. Re-read the actual code/SDK types before trusting anything below.

## OpenAPI endpoints confirmed (SDK types, not deploy-cli assumptions)

- **customDomains** - full collection: `list`/`get`/`create`/`update`/`delete`, plus three
  lifecycle-only actions with no record-shaped body: `getDefault`/`setDefault` (tenant-level "which
  one"), `test`, `verify`. Scopes: `read:custom_domains`/`create:custom_domains`/
  `update:custom_domains`/`delete:custom_domains`.
- **branding themes** - `get`/`getDefault`/`create`/`update`/`delete`. **No `list`.** Scopes all
  `update:branding`/`read:branding`/`delete:branding` (branding's own general scopes, not
  domain-specific ones).
- **prompts custom text** - `prompts.customText.get(prompt, language)` /
  `.set(prompt, language, body)` only - no create/delete, matches `prompts-partials`'s existing
  shape exactly. Scopes `read:prompts`/`update:prompts`.

## `prompts.customText`'s prompt/language enums - confirmed against the installed SDK, not deploy-cli

- `prompt` is `Management.PromptGroupNameEnum` - **much larger** than `prompts-partials`'s own
  `PartialGroupsEnum` (10 entries). Confirm the real SDK enum value list before hardcoding anything
  (deploy-cli's own hardcoded `promptTypes` array in `auth0-deploy-cli/src/tools/auth0/handlers/
prompts.ts` lists 36, e.g. `mfa-push`, `consent`, `common`, `brute-force-protection` - these aren't
  partial-eligible, custom text covers screens partials never will).
- `language` is `Management.PromptLanguageEnum`. **Not a fixed/enumerable set from this endpoint
  itself** - deploy-cli's own `getCustomTextSettings()` (`auth0-deploy-cli/src/tools/auth0/handlers/
prompts.ts:372-376`) sources the language list from **tenant settings' `enabled_locales`**
  (`this.client.tenants.settings.get()`), not a hardcoded list. This project already has that data
  for free via `api.settings.get()` (see project 008's `settings/` entity) - no new API call needed,
  just a dependency from this entity's `list()` on the settings entity's `get()`.
- Net shape: custom text is a **2D key** (prompt x language), and unlike `prompts-partials`'s fixed
  10-prompt set, the full enumeration needs two independent lookups (prompt enum x tenant's own
  enabled_locales) - `list()` would need to fan out `promptCount x localeCount` parallel `get()`
  calls, mirroring `mfaEntity.ts`/`promptPartialsEntity.ts`'s own "synthesize list from parallel
  gets" pattern, just two-dimensional instead of one.
- No create/delete, matches `prompts-partials`'s own "get/set only" shape - likely wants the same
  `deleteByBlanking` (set `{}`) treatment project 009 built for partials, not a new mechanism.

## Branding themes - the real design question, same shape as project 008's singleton call

Checked `auth0-deploy-cli/src/tools/auth0/handlers/themes.ts` (the actual API handler, not just the
directory handler named in this plan) since the write-path logic lives there, not in
`context/directory/handlers/themes.ts` (which is pure file I/O, no stripping/transform - themes.ts,
customDomains.ts under `context/directory/handlers/` have nothing worth porting beyond the directory
convention itself).

- Confirmed via comment in deploy-cli's own code: **"Themes are singletons - at most one per
  tenant."** Despite `create`/`update`/`delete` all existing as separate endpoints, there is only
  ever one theme record, discoverable only via `getDefault()` (no `list()`).
- Deploy-cli's own `getThemes()`: calls `getDefault()`; a **404 means "no theme configured yet"**
  (returns `[]`, i.e. "exists to create"); a **400 means "Universal Login customization isn't
  enabled on this tenant at all"** (returns `null`, skip entirely - different from 404, needs its
  own branch, not lumped in as "not found").
- Deploy-cli's own `updateThemes()`: `create()` when `getThemes()` came back empty, `update(themeId,
...)` when it came back with the one existing record - a decision made at write time, not something
  EntityDefinition already models. Every other singleton built so far (`settings`,
  `universal-login-template`) only ever calls `update()` - this is the first one needing a
  create-or-update branch baked into a single logical "there's exactly one" entity.
- **This needs a decision before coding, same as tenant settings in project 008.** Options, roughly:
  (a) extend `isSingleton` so its `update()` closure itself does the getDefault-then-create-or-update
  branching internally (closest to deploy-cli's own shape, no registry/pushEntity changes needed -
  the branching is invisible outside the one closure); (b) add a new `EntityDefinition` flag for
  "singleton needing create-or-update," handled generically in `pushEntity.ts` (more visible/testable
  at the registry level, but a new mechanism for something that may never recur - no other entity
  reviewed in projects 006-010 has this shape). Leaning toward (a) as the smaller change, but this is
  your call to confirm, not mine to assume.
- 400-vs-404 branch (customization-not-enabled vs. nothing-configured-yet) needs the same kind of
  care project 009 gave `universal-login-template`'s own 404 handling - worth getting right in
  `get()`/`list()` from the start rather than as a follow-up bug.

## Custom domains - mostly a standard collection, with two things needing a decision

- `list`/`get`/`create`/`update`/`delete` map onto `EntityDefinition` exactly like `clients`/
  `actions` already do - no new mechanism needed for the core CRUD.
- **`is_default`/`setDefault` - a cross-record side effect, same shape as existing hooks.**
  Deploy-cli's `processChanges` calls `client.customDomains.setDefault({ domain })` once, after all
  records are written, for whichever record has `is_default: true` locally (and validates at most one
  local record claims it). This fits the existing `publishAfterWrite` hook pattern
  (`EntityDefinition.publishAfterWrite`, built in project 006 for action-modules' publish-after-push
  and actions' deploy-after-push) almost exactly - `is_default === true` -> call `setDefault`. Should
  be able to reuse that mechanism directly rather than inventing a new one.
- **`verify`/`test` - genuinely new, no existing precedent.** Neither is a record mutation; `verify`
  kicks off/advances DNS-based ownership verification (relevant right after `create`, since a new
  custom domain sits `pending_verification` until this - or an upstream auto-check - succeeds);
  `test` is an ad hoc diagnostic call. Deploy-cli's own handler **does not call either of these at
  all** - it only creates/updates/deletes/sets-default, leaving verification as something done
  outside the deploy-cli flow entirely. Options: (1) leave both out of scope for this pass, matching
  deploy-cli's own choice, revisit if you actually need them; (2) wire `verify` into
  `publishAfterWrite` too (auto-verify every create, best-effort); (3) a separate one-off command
  outside the regular pull/push/clone/watch/delete set. No precedent in this repo to lean on either
  way - needs your call.

## Error handling - confirmed as a real, separate gap (not specific to these three entities)

- `packages/core/src/management-api/api-client.ts`'s `ManagementApiError` (the only error type
  thrown by any Management API call in this project) currently carries only `status` and a `message`
  string pulled out of the parsed response body's own `message` field
  (`parseResponse`, api-client.ts:67-77) - **the rest of the parsed error body (`errorCode`,
  `data`/any other API-specific detail fields) is discarded**, not just unused - `parseResponse`
  never keeps a reference to the full parsed object once it extracts `.message`.
- **No command's `.action()` handler, and `bin/demo.ts` itself, wraps execution in any try/catch.**
  Every `registerXCommand` reviewed (`pull.ts`/`push.ts`/`watch.ts` are the three with
  `ManagementApiError`-aware catches already, and those are narrow - specific 404 branches mid-flow,
  not a top-level catch-all) lets anything else propagate. An uncaught `ManagementApiError` today hits
  Node's default unhandled-rejection handler, which is exactly the "shown as call stacks" problem
  named in the original request - there's no single place this is formatted today, so this is a
  cross-cutting fix, not something that falls out of adding the three entities.
- Two separable pieces: (1) capture the full parsed error body on `ManagementApiError` (a `data`
  field alongside the existing `status`/`message`), not just the one `message` string; (2) a single
  shared place that catches an escaping error at the CLI boundary and prints
  status/message/data cleanly instead of a stack trace - most likely one wrapper function each
  `registerXCommand`'s `.action()` passes through, or a single `process.on("unhandledRejection", ...)`
  in `bin/demo.ts` - needs your call on which, and whether this should land as its own small first
  step before the three entities or get folded in alongside whichever entity is built first.

## Decisions confirmed with the user (2026-12-08), before any code written

1. **Branding themes' create-or-update branching lives inside the singleton's own `update()`** -
   option (a) above. `update()` calls `getDefault()` first, then `create()` or `update(themeId, ...)`
   accordingly, matching deploy-cli's own `getThemes()`/`updateThemes()` shape. No new
   `EntityDefinition` mechanism, no `pushEntity.ts`/registry changes beyond the ordinary singleton
   wiring `settings`/`universal-login-template` already established.
2. **Custom domains' `verify`/`test`: out of scope for this pass**, matching deploy-cli's own choice
   exactly. Only `list`/`get`/`create`/`update`/`delete` plus `is_default` -> `setDefault` (via
   `publishAfterWrite`) get built. Revisit later if actually needed.
3. **Error handling fix comes first, as its own small step**, before any of the three entities are
   built - keeps the two concerns cleanly separated. Plan: capture the full parsed API error body on
   `ManagementApiError` (new `data` field alongside `status`/`message`), then add a single shared
   catch point at the CLI boundary that prints status/message/data instead of a stack trace.

## Error handling fix - built 2026-12-08

- `ManagementApiError` (`packages/core/src/management-api/api-client.ts`) gained a fourth
  constructor arg, `data?: Record<string, unknown>` - `parseResponse` now passes the whole parsed
  error body, not just the `message` field it already pulled out. `message`/`status` are unchanged
  (still on the error itself, `message` still the same `"Failed to {path}: ({status}) {apiMessage}"`
  string every existing 404-aware catch already matches against).
- New `printCliError(err: unknown)` in `packages/core/src/ui.ts` (same module as `printWarning`/
  `printStepDone`) - a `ManagementApiError` prints its own `message` (already has path+status+API
  message together) then, if `data` has anything beyond the `message` key already shown, prints that
  as formatted JSON below it. A plain `Error` prints just its message; anything else gets
  string-coerced. Exported from `packages/core/src/index.ts` via the existing `export * from
"./ui.js"`.
- `bin/demo.ts` switched `program.parse()` -> `await program.parseAsync()` (top-level await - this
  repo is `"type": "module"` throughout, so that's fine) wrapped in one try/catch that calls
  `printCliError` and sets `process.exitCode = 1`. This was the actual root cause of "shown as call
  stacks" - commander's own docs are explicit that `parse()` doesn't await async `.action()`
  handlers, so a rejected promise from inside one became an unhandled rejection (Node's default
  stack-trace printer) before this fix, regardless of what `ManagementApiError` itself carried.
  Confirmed via `node_modules/commander/lib/command.js` - `_parseCommand` is async and does
  `await this._actionHandler(...)`, so `parseAsync` genuinely propagates an action's rejection back
  to this one catch.
- Tests: a new case in `packages/core/src/management-api/index.test.ts` (status/message/data all
  captured on a 404), and a new `packages/core/src/ui.test.ts` covering `printCliError`'s four
  branches (`ManagementApiError` with extra data, with none, a plain `Error`, a non-`Error` value).
- Build/test/lint/format all green. No README change - this is error-output formatting, not a new
  command or flag.

## Custom domains - built 2026-12-08

- `packages/core/src/management-api/custom-domains/` - one file per endpoint
  (`list-`/`get-`/`create-`/`update-`/`delete-custom-domain.ts` plus `set-default-custom-domain.ts`
  for `PATCH /custom-domains/default`), rolled up by `index.ts`'s `createCustomDomainsNamespace`,
  same shape as `clients/`. No `exportFields.ts` - unlike `clients`/`actions`, nothing in
  `CustomDomain`'s GET/LIST response is a live secret or something the API would reject echoed
  straight back; every field is either real config or read-only reference data, kept the same way
  `clients` keeps `created_at`/`updated_at` for reference. See the module's own `README.md` for the
  full reasoning, including why `test`/`verify`/`getDefault` aren't built at all (per the "leave
  out of scope" decision above).
- **Strip lists verified against the real SDK types, not carried over from deploy-cli.** Diffed
  `CustomDomain` (the GET/LIST shape) against `CreateCustomDomainRequestContent`/
  `UpdateCustomDomainRequestContent` directly (`node_modules/auth0/dist/cjs/management/api/
requests/requests.d.ts`) - update in particular only accepts
  `tls_policy`/`custom_client_ip_header`/`domain_metadata`/`relying_party_identifier`, more
  restrictive than it first looked. Confirmed the current API's `CustomDomain` type has no
  `created_at`/`updated_at` at all (deploy-cli's own `stripUpdateFields` names both - stale, not
  ported) and no live secret anywhere in the response (`certificate`'s fields are just
  `status`/`error_msg`/`certificate_authority`/`renews_before` - no `cname_api_key`; that only ever
  appears in `verify()`'s own response, which isn't built).
- **Cast-through-`unknown` needed, same as action-modules/actions.** `CustomDomain`/
  `CreateCustomDomainRequestContent`/`UpdateCustomDomainRequestContent` are plain interfaces with
  no catch-all index signature (unlike `Management.Client`, which ends in `[key: string]: any;`) -
  a direct `as Record<string, unknown>` fails to compile ("Index signature for type 'string' is
  missing"). Every call site in `create-custom-domain.ts`/`update-custom-domain.ts`/
  `entityRegistry.ts`'s new entry casts through `unknown` first, matching the existing
  action-modules/actions precedent and comment in `entityRegistry.ts`.
- `entityRegistry.ts`: `identifierField: "custom_domain_id"`, `fileName: (record) =>
String(record.domain)` (matches deploy-cli's own `objString`). `publishAfterWrite` calls
  `api.customDomains.setDefault({ domain })` whenever the pushed record's own `is_default` is
  `true` - reuses the existing hook mechanism directly, no new `EntityDefinition` field needed.
  **Not built**: a "no more than one local record marks `is_default: true`" validate check (what
  deploy-cli's own `validate()` did) - `generate`/`validate` support is deferred for this entity the
  same way it was for `universal-login-template`/`prompts-partials` in project 009; revisit
  together if wanted.
- Tests: `create-custom-domain.test.ts`/`update-custom-domain.test.ts` (strip lists, both
  directions), `custom-domains/index.test.ts` (scopes, `setDefault`'s request shape), and a new
  `describe("custom-domains.publishAfterWrite", ...)` block in
  `packages/tenant-config/src/entityRegistry.test.ts` mirroring the existing action-modules/actions
  ones.
- `packages/tenant-config/README.md` updated: `custom-domains` added to `pull --all`'s entity list,
  plus a short paragraph (matching `mfa`/`prompts-partials`'s own) on the `is_default` ->
  `setDefault` behavior and why `verify`/`test` are out of scope.
- Build/test/lint/format all green (995 tests passing).

## Custom domains `generate` + post-import CNAME reporting - built 2026-12-08

User follow-up request on the same entity: a built-in `generate` flow for an Auth0-managed custom
domain, and surfacing the DNS record the tenant's response says to add once one's actually created.

- `generate/entity-handlers/customDomains.ts` (`handleCustomDomain`) - a third `BUILT_IN_TYPES`
  entry in `commands/generate.ts` (`"Custom Domain (Auth0-managed)"`, alongside `Partial`/`ULP
Template`), needing no templates directory at all, same as those two. Prompts only for the
  domain name (`prompts.text`) and writes `{ domain, type: "auth0_managed_certs" }` via
  `writeEntityRecord` - confirmed against `CreateCustomDomainRequestContent` that `domain`/`type`
  are the only two required fields (the "basic structure" the user asked for; everything else -
  `tls_policy`/`custom_client_ip_header`/`domain_metadata`/`relying_party_identifier` - is optional
  and left for a hand-edit). Only the `auth0_managed_certs` provisioning type is offered - a
  self-managed cert needs its own uploaded certificate/key out of band, out of scope for a
  generated starting point. Prompts to overwrite if a file for that domain already exists locally,
  same pattern as `universalLoginTemplate.ts`'s own overwrite confirmation.
- `commands/push.ts`'s new `reportCustomDomainVerification(entity, filePath)` - gated on
  `entity.name === "custom-domains"` (same no-op-for-everything-else shape as
  `reportModulePublishes`/`reportActionTriggerBindings` already in this file), called right after
  every `--import` create path (`importForEntity`'s `importAll` branch, its `"__all__"` choice, and
  its single-file branch). Reads back the file `--import` just wrote (rather than threading
  `create()`'s raw response through - `importAllNewFiles` only ever returns file paths for what it
  created) and prints each entry in the response's own `verification.methods` - this is "the object
  coming back" the user asked about: Auth0 returns the DNS record to add
  (CNAME for `auth0_managed_certs`) as part of the same create response, so there's no need to go
  open the local file to find it. Deliberately only fires on import/create, not a later push/update
  of an already-verified domain.
- Tests: `generate/entity-handlers/customDomains.test.ts` (basic record shape, empty-domain
  rejection, overwrite prompt both ways). `reportCustomDomainVerification` itself has no dedicated
  test - `push.ts` has no test file at all today (its existing `reportModulePublishes`/
  `reportActionTriggerBindings` aren't unit-tested either; the real logic they call out to is
  tested in `reconcileModuleVersion.test.ts`/`reconcileTriggerBindings.test.ts` instead), so this
  follows that same established convention rather than introducing the first `push.test.ts` for
  one small gate function.
- `packages/tenant-config/README.md` updated: `generate`'s `--dir` bullet and entity-type list now
  mention `Custom Domain (Auth0-managed)` as a third built-in type, and `push`'s own section notes
  the post-import CNAME reporting.
- Build/test/lint/format all green (999 tests passing).

## Branding themes - built 2026-12-09

Implemented per the decision confirmed earlier: the create-or-update branching lives inside the
singleton's own `update()` closure, not a new `EntityDefinition` mechanism - option (a) from the
original review.

- `packages/core/src/management-api/branding-themes/` - thin, mechanical primitives only
  (`get-default-theme.ts`/`create-theme.ts`/`update-theme.ts`), mirroring the three real endpoints
  1:1, same as every other entity module - deliberately does **not** contain the get-or-create
  decision itself (see this project's own boundary: sequencing belongs in `packages/tenant-config`,
  not here).
  - Confirmed against the real SDK: `CreateBrandingThemeRequestContent`/
    `UpdateBrandingThemeRequestContent` are identical in shape to `GetBrandingThemeResponseContent`
    minus `themeId` (server-assigned, stripped by both `create-theme.ts`/`update-theme.ts`) - no
    live secrets anywhere in this resource.
  - Both `create`/`update` use the `update:branding` scope, not a dedicated create scope -
    confirmed via the OpenAPI reference, not assumed.
  - **`get()`'s 400-to-404 normalization** - `GET /branding/themes/default` 404s when no theme's
    been created yet, but can also 400 when Universal Login customization isn't enabled on the
    tenant at all (confirmed against `auth0-deploy-cli`'s own `getThemes()` - its 404/400 split).
    Both mean "nothing to pull" in practice, so `get()` normalizes a 400 into a `ManagementApiError`
    with status 404 before it ever leaves this module - `pullEntity.ts`'s existing singleton-404
    handling (the same path `universal-login-template` already relies on, see project 009) then
    covers both with zero changes needed there.
  - **No `delete()`** - branding themes do have a real `DELETE /branding/themes/:themeId` endpoint,
    but every singleton is filtered out of this project's delete code paths today regardless
    (`deleteEntity.ts`, `commands/delete.ts`) - same reasoning as `universal-login-template`'s own
    scope decision in project 009, not re-litigated here.
- `packages/tenant-config/src/brandingThemeEntity.ts` (`updateBrandingTheme`) - the actual
  get-or-create branching: calls `api.brandingThemes.get()` first (catching only a 404 - anything
  else rethrows), then `create()` if nothing exists or `update(current.themeId, ...)` if it does.
  Strips the local record's own `themeId` field once here (kept in local config for reference, same
  as every other read-only field in this project, but neither endpoint accepts it) rather than
  duplicating that strip in both branches.
- `entityRegistry.ts`: new `"branding-theme"` singleton entry (`isSingleton: true`, no
  `create`/`delete`/`identifierField`, `fileName: () => "theme"`, matching `settings`/
  `universal-login-template`'s own convention) - `update` delegates straight to
  `updateBrandingTheme`, the one singleton `update` closure in the registry that isn't a plain
  pass-through.
- **Cast-through-`unknown` needed again** - `GetBrandingThemeResponseContent`/
  `CreateBrandingThemeRequestContent`/`UpdateBrandingThemeRequestContent` are plain interfaces with
  no catch-all index signature, same wrinkle `custom-domains` hit - every call site casts through
  `unknown` first.
- Tests: `create-theme.test.ts`/`update-theme.test.ts` (the `themeId` strip, both directions),
  `branding-themes/index.test.ts` (the 400→404 normalization, a plain 404 passing through
  untouched, any other error rethrown, scopes), `brandingThemeEntity.test.ts` (create vs. update
  branch, non-404 rethrow), and `entityRegistry.test.ts`'s own `describe("branding-theme", ...)`
  block (matching `settings`/`universal-login-template`'s existing per-singleton test shape).
- `packages/tenant-config/README.md` updated: `pull --all`'s entity list and the `delete` section's
  singleton list both now include `branding-theme`, plus a new paragraph (next to `custom-domains`'s
  own) explaining the create-or-update wrinkle and the 400/404 "nothing to pull" cases.
- **Not built this pass**: `generate` support for `branding-theme` - not asked for this session
  (only custom domains got a built-in `generate` handler); revisit together if wanted, same as
  every other entity's `generate` gap noted elsewhere in this project's history.
- Build/test/lint/format all green (1020 tests passing).

## Branding restructured into one `"branding"` entity (settings + theme) - 2026-12-09

User follow-up, prompted by comparing `GET /branding` against the theme data directly (see that
conversation): the two are independent API resources with no shared data and no sync between them
(confirmed by diffing SDK types - the theme has no `favicon_url` equivalent at all, and its own
`page_background.background_color` is a plain string, no gradient support, unlike `/branding`'s own
`colors.page_background`). Despite that, the user wanted both grouped under one local `branding/`
directory rather than two unrelated top-level ones - modeled explicitly after how `mfa` already
groups Guardian/MFA's disparate sub-resources. Confirmed with the user first (since Auth0 only ever
discovers **one** theme - no list endpoint, `auth0-deploy-cli`'s own comment says "singletons, at
most one per tenant" - "all the available themes as separate files" turned out not to be
achievable/meaningful as a true multi-file collection): landed on a single `theme.json` next to
`settings.json`, not a `themes/` directory, matching that even `mfa`'s own "factors" sub-resource
(a real list) is still one file with an array inside, never one file per item.

- **New `packages/core/src/management-api/branding-settings/`** - `get-branding.ts`/
  `update-branding.ts` (`GET`/`PATCH /branding`), rolled up by `createBrandingNamespace`. No field
  stripping at all - confirmed `GetBrandingResponseContent`/`UpdateBrandingRequestContent` have
  exactly the same four fields (`colors`/`favicon_url`/`logo_url`/`font`), nothing read-only in
  between - the simplest entity module built so far. Wired into the composition root as
  `api.branding` (singular - `api.brandingThemes` stays separate, unchanged).
- **The standalone `"branding-theme"` singleton entity is gone**, replaced by `"branding"`: a
  non-singleton with synthetic `identifierField: "id"`, same shape as `"mfa"`. New
  `packages/tenant-config/src/brandingEntity.ts` (`listBrandingRecords`/`getBrandingRecord`/
  `updateBrandingRecord`) dispatches two synthetic ids - `"settings"` (new, straight to
  `api.branding`) and `"theme"` (unchanged logic, still `brandingThemeEntity.ts`'s
  `updateBrandingTheme` - that file and its own get-or-create branching weren't touched, just
  rehomed as one case in a dispatcher instead of the registry's own `update` closure directly).
  `listBrandingRecords` skips the theme the same way `mfaEntity.ts` skips an unconfigured
  sub-resource (404, already normalized from a 400 by `branding-themes/index.ts` - no change needed
  there either).
- **No new generic machinery needed for clone/delete** - `"branding"` has no `create()`/`delete()`
  for either sub-resource, exactly the same shape `"mfa"` already has, so it automatically inherits
  the exact same, already-correct handling project 009 built generically
  (`canDeleteEntity`/`cloneSingleFile`'s `!entity.create` check) - nothing needed changing in
  `deleteEntity.ts`/`cloneEntity.ts`/`commands/delete.ts` for this.
- Directory: `tenants/<tenant>/branding/settings.json` + `tenants/<tenant>/branding/theme.json`.
- Tests: `branding-settings/index.test.ts`/`update-branding.test.ts`, `brandingEntity.test.ts`
  (dispatch for both ids, the 404-skip, the re-throw-on-other-errors case, `"theme"` deferring to
  `updateBrandingTheme`), and `entityRegistry.test.ts`'s own `describe("branding", ...)` - now a
  thin wiring smoke test (no create/delete, synthetic identifierField, fileName from the record's
  own id) mirroring how `mfaEntity.ts`'s own registry entry has no equivalent deep test (the real
  coverage lives in the entity file itself) - replaced the old, now-stale `"branding-theme"`
  describe block.
- `branding-themes/README.md` updated: the "singleton" framing in its 400-to-404 and no-`delete()`
  sections was no longer accurate once `"branding"` stopped being registered as a singleton -
  corrected to describe the real mechanism (`brandingEntity.ts`'s 404-skip,
  `canDeleteEntity`/`!entity.create`) instead.
- `packages/tenant-config/README.md` updated throughout: `pull --all`'s entity list now says
  `branding` instead of `branding-theme`; the explanatory paragraph was rewritten to cover both
  sub-resources and why they're independent data; the `delete` section's singleton list dropped
  `branding-theme` (no longer a singleton) and its "no delete()" sentence now covers `branding`
  alongside `mfa`.
- Build/test/lint/format all green (1034 tests passing).

## `branding-ulp` rename + flattened directory structure - 2026-12-09

User follow-up: `universal-login-template/template/metadata.json` (plus its `body.liquid` sidecar)
felt unnecessarily nested for something that's only ever one file - asked to rename the entity to
`branding-ulp` and drop the `template/` subdirectory layer entirely. Also asked whether it should
fold into `branding` instead (see "Recombine?" below - answered no).

- **`localEntityFiles.ts` generalized, not special-cased.** The `<entity>/<baseFileName>/` nesting
  every codeField/nestedCodeFields entity used existed to keep several different records' sidecars
  from colliding - irrelevant for a singleton, since there's only ever the one record. New
  `recordDirectory`/`recordDirectoryRelative` helpers skip the `baseFileName` segment entirely
  whenever `entity.isSingleton` is true, used uniformly by `metadataFilePath` (now exported),
  `writeEntityRecord`/`writeNestedCodeFields`'s sidecar path construction, `readEntityRecord`,
  `removeLocalRecord`, and `localFileNames`. The flattened metadata file is named
  `<baseFileName>.json` (`template.json`), not a generic `metadata.json` - deliberately matching
  the naming convention every plain flat entity (`settings`, `clients`) already uses, so
  `resolveFileTarget.ts`'s existing 3-segment `--file` handling (`tenants/<tenant>/<entity>/
<file>.json`) keeps working for the metadata file with zero changes there. (A sidecar `.liquid`
  file still can't be targeted directly via `--file` - true before this change too, for the
  non-flattened 4-segment case; not expanded here, out of scope.)
- **Found and fixed a latent bug while tracing this through**: `cloneEntity.ts`'s
  `isLegacyFormatSource` hardcoded its own duplicate of the "new format" path instead of calling
  `metadataFilePath` - harmless before (the duplicate happened to match), but would have
  misdetected a flattened singleton's current-format file as the legacy auth0-deploy-cli split
  format (its "legacy" fallback path and the real flattened path are now the same flat
  `<baseFileName>.json`). Fixed by exporting `metadataFilePath` and having `cloneEntity.ts` call it
  instead of duplicating the convention.
- **`watchEventFileName.ts`/`commands/watch.ts`** both needed a singleton branch too -
  `baseFileNameFromWatchEvent` now matches a flattened singleton's metadata/sidecar filenames
  directly (zero directory levels deep) instead of assuming one level, and `recordLabel` prints
  just `${entity.name}` for one instead of `${entity.name}/${baseFileName}`.
- **Core module left alone.** `packages/core/src/management-api/universal-login-template/` keeps
  its name - it mirrors the real API endpoint path, not this project's own local entity/directory
  grouping, same as `custom-domains` reusing `api.customDomains` without renaming that module too.
  Only the `entityRegistry.ts` entry's own `name` field (and every tenant-config-layer reference to
  it - the generate handler, test fixtures) changed.
- **Recombine into `branding` instead of renaming? No** - raised and declined. `branding`'s two
  existing sub-resources (`settings`, `theme`) are both plain JSON with no sidecar;
  `hasCodeSidecars`/`codeField` are _entity-wide_ flags, not per-record, so adding `branding-ulp` as
  a third sub-resource would force `settings.json`/`theme.json` into their own per-id
  subdirectories too (the exact nesting this rename exists to remove), purely because one sibling
  needs a Liquid sidecar. Kept separate - documented in `packages/tenant-config/README.md`.
- Tests updated throughout: `localEntityFiles.test.ts` (flattened write/read round-trip, a new
  `localFileNames` case for the singleton-codeField shape), `watchEventFileName.test.ts` (flattened
  match/no-match cases replacing the old nested ones), `pullEntity.test.ts` (its own
  `fakeOptionalSingletonEntity` fixture, renamed and updated to the flattened path),
  `entityRegistry.test.ts` (renamed describe block), `generate/entity-handlers/
universalLoginTemplate.test.ts` (renamed entity lookup, flattened pre-existing-file setup).
- `packages/tenant-config/README.md` updated: a new explanatory paragraph for `branding-ulp`
  (why it's flatter than every other codeField entity, and why it stayed out of `branding`), every
  `universal-login-template` entity-name mention elsewhere in the file renamed, `pull --all`'s
  entity list updated. `branding-themes/README.md`'s own stale `universal-login-template` mentions
  (precedent comparisons) renamed too.
- Build/test/lint/format all green (1036 tests passing).

## `clone` and the branding entities - investigated, not a bug

User observation: none of the branding entities (or `custom-domains`) show up in `clone`. Traced
`commands/clone.ts`/`cloneEntity.ts` in full - this is working as designed, not a gap:
`clone`'s interactive/`--all` modes only offer entity types `localEntityNames(sourceTenantDir)`
finds a directory for (same contract `pull`/`push` already use for their own `--local`/`--all`
modes) - an entity that's never been pulled for the tenant you're cloning _from_ simply won't
appear, regardless of how long it's been registered. `cloneEntity.ts`'s own per-record logic
(`cloneSingleFile`'s `!entity.create` branch, etc.) already handles every one of these entities
correctly with no special-casing needed - confirmed by reading it end to end, not just by it
compiling. An explicit `clone --entity branding`/`--entity custom-domains` already works today
regardless of local state (attempts the clone, reports 0 files cloned if there's nothing there) -
no code change needed; just `pull` the entity for the source tenant first, or use `--entity`
explicitly instead of the interactive picker.

## Status: closed

Custom domains, branding settings, the branding theme, and `branding-ulp`'s rename/flatten are all
built, tested, and documented. The one remaining item from this plan's original scope - prompts
custom text - continues in
`agents/plans/013 Add prompts custom text.md`.
