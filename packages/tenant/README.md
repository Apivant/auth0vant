# auth0-demo-tenant

The `demo init`, `demo validate`, `demo validate-list`, `demo pull`, `demo generate`, `demo push`,
`demo report`, `demo watch`, `demo fix`, `demo delete`, and `demo token` commands - everything to
do with scaffolding a project, connecting it to a tenant, and managing that tenant's config as
local files, outside of a push/deploy.

See `projects/003 Restructure.md` for the full plan this package is part of - including the legacy
`auth0-deploy-cli`-based export/import/deploy pipeline (`src/deploy`, `src/scripts/`) it was built
to replace. That pipeline was fully superseded by this package's own `pull`/`push`/`watch`/
`generate` well before it was finally deleted, along with the `auth0-deploy-cli` dependency itself
(confirmed unreachable from `bin/demo.ts`, this project's one real CLI entry point, before removal).

See [`docs/commands/`](../../docs/commands/) for user-facing usage and flags for every command.
Everything below is implementation detail, not the place to look for "what flags does X take."

Both `pull` and `push` are built against this repo's own Management API client (`auth0-demo-core`).
`localEntityFiles.ts` (reading and writing a tenant's local `<entity>/<file>.json` files) is shared
by both, so neither depends on the other - `watch` builds on the same pieces too (see
[`docs/commands/watch.md`](../../docs/commands/watch.md)).

Each entity module itself (not `pull`/`push`) is responsible for keeping live secrets and
read-only fields out of what it returns - see `management-api/clients/exportFields.ts` for the
live example (`client_secret`, `signing_keys`, and the rest, stripped from every
`get()`/`list()`/`create()`/`update()` result) - so every consumer of the Management API client
gets this for free. `created_at`/`updated_at` are the one exception: kept in local config (by a
module's own fields, not `pull`'s stripping - see below), and stripped independently on the way back
out by `create-client.ts`/`update-client.ts` instead - which also strip whatever else the API itself
rejects on write (`client_id`, `encrypted`, ...). A real local record was used to verify this live
before trusting either list was complete.

`pull` itself strips a record's own `updated_at` before writing it to disk, unless this tenant's
`.auth0vant.json` sets `"keepUpdatedAt": true` - it bumps on every round-trip through the API
regardless of whether anything meaningful changed, which otherwise shows up as unrelated noise in a
PR diff. `created_at` is unaffected, since it doesn't change after the fact the same way. See
`keepUpdatedAtConfig.ts` and [`docs/commands/pull.md`](../../docs/commands/pull.md).

`src/testUtils/databaseScriptTestUtils.cjs` holds the mock-building helpers a scaffolded
project's own database connection script smoke tests are written against (`loadScript`/
`runScript`/`createMockRequest`) - plain CommonJS, not TypeScript, since those tests run under
Jest rather than tsx. `demo init` wires a scaffolded project's `jest.config.js` to run them; see
`packages/init/README.md`.

Action smoke tests use Auth0's own official `@auth0/actions` package instead (also a devDependency
`demo init` adds) - each trigger's `test` subpath exports `getDefaultArguments()` (a realistic
`event`/`api` pair for that trigger) and `loadAction(filename, modules?)` (compiles the real
`code.js` in a vm and runs it via `.execute("onExecutePostLogin", event, api)`, handling an
Action's own `require("actions:<module-name>")` through an explicit `modules: [{ name, filename }]`
array - no custom Jest resolver needed). Still tagged "beta" upstream, so its API may shift
between versions.

An action's own `supported_triggers[0].id`/`.version` (in its `tenants/<tenant>/actions/<name>.json`)
is exactly the trigger/version segment of the subpath to import:

| `supported_triggers[].id`       | version | import from                                            |
| ------------------------------- | ------- | ------------------------------------------------------ |
| `post-login`                    | `v3`    | `@auth0/actions/post-login/v3/test`                    |
| `post-user-registration`        | `v2`    | `@auth0/actions/post-user-registration/v2/test`        |
| `pre-user-registration`         | `v2`    | `@auth0/actions/pre-user-registration/v2/test`         |
| `post-change-password`          | `v2`    | `@auth0/actions/post-change-password/v2/test`          |
| `password-reset-post-challenge` | `v1`    | `@auth0/actions/password-reset-post-challenge/v1/test` |
| `send-phone-message`            | `v2`    | `@auth0/actions/send-phone-message/v2/test`            |
| `custom-email-provider`         | `v1`    | `@auth0/actions/custom-email-provider/v1/test`         |
| `custom-phone-provider`         | `v1`    | `@auth0/actions/custom-phone-provider/v1/test`         |
| `custom-token-exchange`         | `v1`    | `@auth0/actions/custom-token-exchange/v1/test`         |
| `credentials-exchange`          | `v2`    | `@auth0/actions/credentials-exchange/v2/test`          |
| `event-stream`                  | `v1`    | `@auth0/actions/event-stream/v1/test`                  |

Only each trigger's newest version ships a `test` subpath (e.g. `post-login/v1`/`v2` have type-only
exports, no runtime harness) - an older action should be upgraded to the version listed above to
get a working smoke test.

`tenantConfigFile.ts` is this package's one place for per-tenant tool config outside of the
entities themselves: a `.auth0vant.json` file, read from both `tenants/<tenant>/` and `tenants/`
(the shared one, for every tenant) and merged - tenant keys override the shared file's matching
keys, one level deep, so (for example) a tenant can override just one sub-key of `validate` without
losing the shared file's other settings. Any command can land its own top-level key in this same
file; `validate`'s `skipCodes`/`skipInstances`, `push`'s `settings.unwritableFlags` (both below),
and `pull`'s `keepUpdatedAt` are the only ones that exist today.

Every "Which entity type?" prompt (`pull`/`push`/`clone`/`delete`/`watch` - see each command's own
doc for what that looks like) is built from the same `displayName`, defined once per entity in
`entityRegistry.ts` (`entityLabel`/`sortEntitiesByDisplayName` there are the shared
formatting/sorting used everywhere), never by registration order.

## `init`

Scaffolds a new project directory and connects it to an Auth0 tenant. It's the only command meant
to run before anything else is cloned or installed (see the root CLI's `bin/demo.ts` for how
that's wired) - its own supporting code (`init/`) lived in a separate `auth0-demo-init` package
until it moved in here alongside every other command, since the two were always meant to be used
together.

See [`docs/commands/init.md`](../../docs/commands/init.md) for usage, what it prompts for, and
what it creates.

`.gitignore` is the one project file a re-run still touches: every other file is skipped outright
if already present, but `.gitignore` gets whatever required secret-file patterns it's still
missing appended even if one already exists, since a starter template's own `.gitignore` is likely
missing them and leaving it untouched would defeat the point.

`eslint.config.js`/`jest.config.js` are generated from the same source `validate` itself checks
against (see `validate/utils/scriptEslint.ts`), so a scaffolded project's lint rules can't drift
from what `demo validate` actually enforces.

A scaffolded project's `package.json` defaults to a sibling-checkout (`file:`) dependency on this
repo rather than its published form, so local edits here take effect without reinstalling - see
[`docs/commands/init.md`](../../docs/commands/init.md) for the npm scripts that switch it to
GitHub's `main` branch and back.

## `validate`

Runs local tenant config through the checks in `validate/entity-handlers/` - no Management API
client involved, since everything it needs is already on disk. See `validate/README.md` for the
checks themselves, validation codes/levels, and the `.auth0vant.json` format, and
[`docs/commands/validate.md`](../../docs/commands/validate.md) for usage and flags.

## `validate-list`

Lists every validation code `validate` can produce, grouped by entity and sorted by level, along
with what each one checks. See
[`docs/commands/validate-list.md`](../../docs/commands/validate-list.md).

## `pull`

Reads live from the Auth0 Management API (via this repo's own API client, not `auth0-deploy-cli`)
and writes one JSON file per record to `tenants/<name>/<entity>/<record name>.json` - keys
alphabetized, live secrets and read-only fields stripped before anything touches disk. Never writes
back to Auth0.

See [`docs/commands/pull.md`](../../docs/commands/pull.md) for usage, flags, and the current list
of entity types `--all` pulls. Every entity type is an entity module that actually exists under
`packages/core/src/management-api/` - a new entity becomes pullable by adding one entry to
`entityRegistry.ts` once its management-api module exists. (`branding-ulp` is named after its own
local directory, not the `management-api/universal-login-template/` module it wraps - the two are
allowed to differ, same as `custom-domains` reusing a core module without renaming it to match.)

Writes/overwrites a file per record currently in the tenant. A local file whose id isn't among
what the tenant just returned - the record was deleted on the tenant since the last pull - is
never removed silently; every pull mode prompts to delete it instead
(`pullEntity.ts`'s `staleFiles`, `localEntityFiles.ts`'s `confirmAndRemoveMissingRecord`). A
rename (the record's own name changed on the tenant) is handled separately and silently, since
it's still the same record.

`mfa` is one entity covering Auth0's Guardian/MFA config - in reality ~10 independent GET/PUT
endpoints (session settings, policies, factors, and one each for phone/push-notification/email/duo
sub-settings), each its own shape, with no id of its own. Rather than 10 separate top-level
directories, they're modeled as one entity whose records each get a synthetic `id` (`settings`,
`policies`, `factors`, `duo-settings`, ...) - see `mfaEntity.ts` - so they land together under
`tenants/<tenant>/mfa/` while still pulling/pushing one file at a time like any other record.
`factors.json` is the one record that isn't a single API call either way: Auth0 only
enables/disables one factor at a time (no bulk endpoint), so a push there calls `PUT
/guardian/factors/{name}` once per factor in the array, then re-fetches the canonical list.

A sub-resource not configured on the tenant (404/403 - e.g. no Duo account) is skipped rather than
failing the pull. Three endpoint families were deliberately left out:

- FCM and FCMv1 push-notification providers - Auth0 has no GET for either, only set/update.
- The legacy per-factor phone/SMS provider, selected-provider, and template endpoints
  (`factors.phone.*`/`factors.sms.*` beyond message-types) - every one of them now 403s with
  "Insufficient privileges to use this deprecated feature. To handle Phone Provider/Templates
  refer to Tenant Phone Settings" on a modern tenant. That newer system
  (`branding.phone.providers`/`templates`) is a genuinely different, full-CRUD resource (several
  providers at once, not a GET/PUT singleton) and belongs in its own entity if this project takes
  that on later, not shoehorned into `mfa`.

A field a GET never echoes back (a provider's secret key/certificate) is handled the same way any
other secret-bearing field in this project is - add it to the local file with a `##PLACEHOLDER##`
and the matching `.env` value (see `keywordPlaceholders.ts`); nothing `mfa`-specific is needed for
that.

`custom-domains` is a standard collection, identified by `custom_domain_id`. Marking a local
record `"is_default": true` makes it the tenant's default custom domain on the next push - handled
through the separate `PATCH /custom-domains/default` endpoint (`entityRegistry.ts`'s
`publishAfterWrite`), not through `create`/`update` themselves, which don't accept that field.
Verifying a new custom domain's DNS ownership (`verify`) and the ad hoc `test` call are both out of
scope for this project - neither maps onto a plain CRUD write, and `auth0-deploy-cli`'s own handler
never calls them either.

`resource-servers` (displayed as "APIs") is a standard collection, identified by `id` - not
`identifier`, which is the audience URL a tenant assigns at creation and can never change
afterward. Every tenant also has at least one built-in system API ("Auth0 Management API", plus
"Auth0 My Account API" on newer tenants, both `"is_system": true`): pulling one down works like any
other record, but pushing it back is restricted - `create`/`delete` both refuse an `is_system`
record outright (the API rejects both regardless of local config), and `update` only accepts a
small allowlist of fields for the two named APIs (everything else, `name` included, the API
rejects for them specifically). See `packages/core/src/management-api/resource-servers/README.md`
for the full allowlist and reasoning - this guardrail lives entirely in that module, not here.

`grants` (displayed as "Client Grants", the local directory name pre-dating this project's own
entity - see `generate`'s own section below) is a standard collection, identified by `id`. Unlike
`auth0-deploy-cli`, which dumps a grant's `client_id`/`audience` as the client/API's own _name_ for
readability and converts back at push time, this project keeps both as the real ids/identifiers a
local file already has - confirmed against this project's own existing consumers
(`generate/entity-handlers/grants.ts`, `packages/app/src/readGrants.ts`) before building this
entity, not assumed. `audience`/`client_id`/`default_for`/`subject_type` are all immutable once set
(stripped on update, since the API rejects them in a PATCH body outright) - an attempted local
change to one of these four fields is simply dropped, not detected or reconciled via delete+recreate
the way `auth0-deploy-cli` handles a changed `subject_type`. Two of `auth0-deploy-cli`'s own
pre-push checks (`client_id`/`default_for` mutual exclusivity, `allow_all_scopes` forbidding a
non-empty `scope`) aren't duplicated here either - both are shapes the API's own 400 already
rejects clearly, surfaced via `printCliError`.

`roles` is a standard collection, identified by `id`. The 13 operations
`tools/openapi/reference/roles.md` lists span three concerns, only one of which this entity
covers: the role resource itself (`name`/`description`/`type`/`owner_id` - standard `POST`/`GET`/
`GET list`/`PATCH`/`DELETE`) plus its own granted permissions (`GET`/`POST`/`DELETE
/roles/{id}/permissions`), merged onto the local record as `permissions` the same way
`connections` merges in `enabled_clients` (see that paragraph above) - `Role` itself carries no
permissions field at all, confirmed against the SDK's own type. `rolesEntity.ts`'s
`syncRolePermissions` diffs against what's actually granted right now rather than trusting local
config alone, then adds/removes exactly that diff via the two dedicated endpoints (there's no
single "replace the whole list" call for role permissions, unlike `connections`' one-PATCH
`enabled_clients`), returning a deduped, sorted list with no redundant re-fetch. Deliberately out of
scope, same as this project not managing actual end users: the other two concerns the reference
file lists - `/roles/{id}/users` (which users are assigned this role - membership data, not the
role's own config, and a different scope family: `create:role_members`/`read:users`/
`read:role_members` instead of `*:roles`) and `/roles/{id}/groups` (the newer Groups feature,
likewise a different scope family: `create:group_roles`/`delete:group_roles`/`read:group_roles`).
No `generate`/`validate` support yet.

`pages` is a singleton covering Auth0's custom error page
(https://auth0.com/docs/customize/login-pages/custom-error-pages) -
`error_page.html`/`url`/`show_log_link`, a sub-object of the tenant settings singleton rather than
its own API resource. `api.errorPage` (`management-api/error-page/`) wraps `GET`/`PATCH
/tenants/settings` scoped to just that key, bypassing `settings`'s own `get()`/`update()`, which
always strips `error_page` (`settings/exportFields.ts`) - redundant with this project's own
dedicated handling here. No separate "mode" field is stored locally: which of `html`/`url` is
live is signaled purely by whether the `html` sidecar file exists, same as every other `codeField`
entity (see `localEntityFiles.ts`) - `tenants/<tenant>/pages/error-page.json` +
`tenants/<tenant>/pages/error-page.liquid` (present only when a custom Liquid/HTML template is
configured). Pushing with no `error-page.liquid` present always recomputes `error_page.url` fresh from
this project's own `.auth0vant.json`'s `deployed_app_base_url` (pointing at the demo app's own
`/error-page` route, see `packages/app/src/routes/error-page/`) rather than trusting whatever
`url` is already in `error-page.json` - and throws a clear error if no `deployed_app_base_url` is
configured, since Auth0's own servers can't redirect to `localhost` (see
`errorPageUrlResolver.ts`). Named `pages` (not `error-page`) to match the directory/entity name
`validate/runValidate.ts`'s XSS/raw-filter checks already ship under.

`branding-ulp` is a singleton (one template per tenant, same as `settings`) whose directory shape
is flatter than every other codeField entity's own: `tenants/<tenant>/branding-ulp/template.json` +
`tenants/<tenant>/branding-ulp/body.liquid`, sitting directly in the entity's own directory rather
than nested one level deeper under a `template/` subdirectory the way `actions`/`action-modules`
nest each of _their_ records under `<name>/`. That extra nesting exists to keep several different
records' sidecars from colliding with each other - irrelevant for a singleton, since there's only
ever the one record, so `localEntityFiles.ts`'s `recordDirectory` skips it entirely for any
`isSingleton` entity. Named after the local directory this project groups it under, not the core
`management-api/universal-login-template/` module it wraps (unchanged) - the two are allowed to
differ, same as `custom-domains` reusing a core module without renaming it to match.

`email-templates` covers `/email-templates/{templateName}` - a fixed set of 14 named templates
(`verify_email`, `welcome_email`, `blocked_account`, ...; see `EMAIL_TEMPLATE_NAMES` in
`emailTemplatesEntity.ts`) rather than a normal list-backed collection, since there's no "list email
templates" endpoint. Each gets its own directory,
`tenants/<tenant>/email-templates/<template name>/metadata.json` +
`tenants/<tenant>/email-templates/<template name>/body.liquid`, the same codeField/`.liquid`
sidecar shape as `branding-ulp`'s own `body`, just one directory per template rather than a flat
singleton. A template that's never been configured 404s on `get()` and is skipped during a bulk
pull, the same way an unconfigured `prompts-partials` prompt is; `async_approval` specifically 403s
instead when a tenant doesn't have that feature enabled, treated the same way. There's no `DELETE`
endpoint either - "removing" a template pushes blank content instead
(`deleteByBlanking`, same as `prompts-partials`). Unlike every other codeField entity here, a push
always goes through `update()` (`PUT`, full replace) first and only falls back to the real `create()`
endpoint on a 404 - a local file's identifier (the template's own fixed name) is always already
present, so the generic push flow never calls `create()` directly, even for a template the tenant
has never configured; see `emailTemplatesEntity.ts`'s own `updateEmailTemplateRecord`.

`email-provider` covers `/emails/provider` - a tenant-wide singleton like `branding-ulp`/`settings`,
landing at `tenants/<tenant>/email-provider/provider.json` (no codeField - `credentials`/`settings`
are plain JSON, not Liquid). Unlike every other singleton here, it has a real `DELETE` endpoint
(confirmed via the installed SDK's own `client.emails.provider.delete()`, not
`auth0-deploy-cli`'s comment claiming otherwise) - `delete --file` actually removes it from the
tenant instead of only ever removing the local file (confirmed with the user 2026-12-16; see
`deleteEntity.ts`'s own `deleteSingleFile`). `get()` always requests every field explicitly - a
bare `GET` only returns `name`/`enabled` by default, silently omitting `credentials`/
`default_from_address`/`settings` otherwise (see `management-api/email-provider/README.md`). Same
"try update() first, create() on 404" push shape as `email-templates` (`emailProviderEntity.ts`'s
own `updateEmailProviderRecord`), for the same reason (no id to check existence by any other way) -
plus its own wrinkle: `credentials` is write-only (a create/update response never echoes back the
actual secret, only non-secret identifying fields), so whatever was just sent is merged back over
the response's own credentials before anything is written locally, the same reasoning as actions'
own `secrets[].value` handling, just for a flat object instead of an array. A push also drops any
blank sub-field (`{ api_key: "" }`) before sending, and omits `credentials` from the request
_entirely_ (not even `{}`) when nothing real is left in it - confirmed as real Auth0 API behavior,
not just tidiness: `PATCH /emails/provider` only preserves the tenant's existing credentials when
the field is left out of the request altogether; sending it at all (even blank) resets them (see
`auth0/terraform-provider-auth0#1377`, fixed by `#1411` making that provider do exactly this). So
editing only `default_from_address`/`enabled` in a local file - leaving `credentials` blank or
absent - updates just that, without clearing out whatever's actually configured on the tenant; see
`emailProviderEntity.ts`'s own `cleanCredentials`.

`phone-templates` covers `/branding/phone/templates` - a genuinely different, newer resource from
the Guardian-factors `/guardian/factors/phone/templates` surface this project's existing
`mfa-phone-*` modules already cover (confirmed with the user 2026-12-16; see
`management-api/phone-templates/README.md`'s own "Not the Guardian/MFA phone sub-resource"
section). Unlike `email-templates`, this is a real collection - a real `list()`, a real
server-assigned `id`, normal `create`/`update`/`delete` - so it needs none of that entity's own
fixed-name-synthesis or inverse update-then-create handling; `type` (one of the fixed
`otp_verify`/`otp_enroll`/`change_password`/`blocked_account`/`password_breach` values) is just a
normal field, used only for this project's own `fileName` since Auth0 only allows one template per
`type` per tenant in practice. Read-only metadata (`channel`/`customizable`/`tenant`, plus `type`
itself on update - immutable once created) is stripped before any write, and `content.syntax`
(update-only read-only) and a blank `content.from` (rejected by the API as `""`) are dropped too -
all confirmed via `auth0-deploy-cli`'s own `PhoneTemplatesHandler`, not independently re-verified
against a live tenant this session; see `management-api/phone-templates/sanitize.ts`.

`phone-provider` covers `/branding/phone/providers` - the same list-based shape as
`phone-templates` (real `list()`/`id`, no fixed path), but treated as a singleton anyway, the same
way `email-provider` is: one local file, `tenants/<tenant>/phone-provider/provider.json`. Auth0
only allows one phone provider per tenant in practice (confirmed via `auth0-deploy-cli`'s own
`PhoneProviderHandler`, which warns if more), but since there's no dedicated "get the current one"
endpoint - only `list()`, which just answers `[]` when nothing's configured - this entity
synthesizes the same 404 shape a dedicated endpoint would throw, so the generic singleton-pull
handling already shared by every other singleton here treats it identically (see
`phoneProviderEntity.ts`'s own `getPhoneProviderRecord`). Same real-`DELETE`-endpoint exception as
`email-provider` (confirmed with the user 2026-12-16, same reasoning applied again) - `delete
--file` actually removes it from the tenant. `credentials` is fully write-only here, even more so
than `email-provider`'s own - none of the SDK's own response types carry a `credentials` field at
all, not even a masked subset - so whatever was sent is restored wholesale after a write rather
than merged field-by-field. Unlike `email-provider`'s own `cleanCredentials`, a blank sub-field is
stripped but an all-around-empty `credentials` object is never collapsed to "omit the whole key":
the `custom` provider's own credentials shape is legitimately `{}` (Action-backed, confirmed via
the SDK's own `CustomProviderCredentials`, an empty interface) - a real, complete value, not
something missing, unlike every one of `email-provider`'s own provider shapes.

`attack-protection` covers six independent `GET`/`PATCH` endpoints (bot detection, breached
password detection, brute force protection, captcha, phone provider protection, suspicious IP
throttling), each its own fixed resource with no id of its own - modeled the same way `mfa` groups
Guardian/MFA's own disparate sub-resources: every record gets a synthetic `id` matching the file
name `validate`'s own pre-existing attack-protection checks already expected
(`bot-detection`, `breached-password-detection`, `brute-force-protection`, `captcha`,
`phone-provider-protection`, `suspicious-ip-throttling`), so pull/push and `validate` point at the
same files with no translation layer. A sub-resource that 404s/403s (not available on this
tenant's plan - `phone-provider-protection` is the newest of the six and the most likely to be
gated) is skipped during a bulk pull, same as an unconfigured `mfa` sub-resource.

`captcha`'s provider objects (`arkose`/`hcaptcha`/`friendly_captcha`/`recaptcha_enterprise`/
`recaptcha_v2`) each carry a write-only secret the `GET` response never echoes back - confirmed
directly against the SDK's own types. Whatever secret was just sent for a provider is merged back
over that same key in the response before it's written locally (sent wins), the same reasoning as
`email-provider`'s own write-only `credentials` handling - see `attackProtectionEntity.ts`'s own
`mergeCaptchaSecrets`. No `generate` support - same reasoning as `settings` (project 008): each
sub-resource always exists exactly once on a real tenant, nothing to scaffold from a template.

`risk-assessments` covers two independent `GET`/`PATCH` endpoints (the top-level risk-assessment
toggle at `/risk-assessments/settings`, and `/risk-assessments/settings/new-device`'s own "remember
this device for N days" setting) - same shape as `attack-protection` just above, same scope family
even (`read:attack_protection`/`update:attack_protection`), just two sub-resources instead of six,
so `riskAssessmentsEntity.ts` mirrors `attackProtectionEntity.ts` directly: synthetic `id`s
(`settings`, `new-device` - no need to spell out the `settings` segment both share), a 404/403
during a bulk pull skipped as "not available on this tenant's plan" rather than failing it (risk
assessment is a newer feature, plausibly gated the same way). No write-only secrets here, so no
merge step like `captcha`'s. No `generate`/`validate` support yet either, same reasoning as
`attack-protection`'s own paragraph above.

`branding` covers two independent Management API resources that both affect the login page's
appearance but share no data: `GET`/`PATCH /branding` (branding settings - `colors`, `favicon_url`,
`logo_url`, `font`, the Classic Universal Login experience) and the branding theme (`GET
/branding/themes/default` plus `create`/`update`, the New Universal Login Experience's much more
granular styling). Changing one never changes the other - confirmed by diffing their SDK types
directly, e.g. the theme has no `favicon_url` equivalent at all, and its page background only takes
a solid color, not the gradient `/branding`'s own `colors.page_background` supports. Modeled the
same way `mfa` groups Guardian/MFA's own disparate sub-resources: neither has a meaningful id of its
own, so each gets a synthetic one (`settings`, `theme`) - see `brandingEntity.ts` - landing as
sibling files, `tenants/<tenant>/branding/settings.json` and `tenants/<tenant>/branding/theme.json`,
rather than two separate top-level directories.

The theme's own write path has a wrinkle `settings`/`branding-ulp` don't have: `create`
and `update` are genuinely separate API endpoints behind this one logical record (at most one theme
exists per tenant - there's no `list()` for it). Pushing `theme.json` always goes through
`brandingEntity.ts`'s dispatch into `brandingThemeEntity.ts`'s `updateBrandingTheme`, which checks
whether a theme already exists first and calls whichever endpoint actually applies. A tenant that's
never configured a theme, or one with Universal Login customization disabled entirely, both read as
"nothing configured" and are skipped during a bulk pull, the same way an unconfigured `mfa`
sub-resource already is. Neither sub-resource has `create()`/`delete()` - "settings" always exists
(nothing to create or delete), and the theme's own real `DELETE` endpoint isn't wired in, same
reasoning as `branding-ulp`'s own scope decision (see `branding-themes/README.md`).

**Why `branding-ulp` isn't a third sub-resource here, despite "it's all branding" being tempting**:
it would be the only sub-resource needing a code sidecar (`body`, a `.liquid` file) while
`settings`/`theme` are both plain JSON - and `hasCodeSidecars`/`codeField` are _entity-wide_ flags
(`localEntityFiles.ts`), not per-record, so declaring `codeField` on `"branding"` to support one
sub-resource would force `settings.json`/`theme.json` into their own subdirectories too (the exact
nesting `branding-ulp`'s own rename below was built to get rid of), purely because a sibling
happens to need a sidecar. Kept separate instead.

`prompts-partials` (displayed as "Prompts - Partials") covers `/prompts/{prompt}/partials` - custom
Liquid snippets inserted into
specific screens of the New Universal Login experience. There's no list endpoint, so (same as
`mfa`) it's synthesized from the fixed set of prompts the endpoint supports, each record getting a
synthetic `id` (the prompt name itself) - see `promptPartialsEntity.ts`. A prompt's partials are a
nested `{ <screen>: { <insertion point>: "<liquid>" } }` object, potentially holding several
independent Liquid strings per record - each one is written to/read from its own `.liquid` sidecar
file under `tenants/<tenant>/prompts-partials/<prompt>/<screen>/<insertion point>.liquid`, rather
than inlined into JSON (`entityRegistry.ts`'s `nestedCodeFields`). A prompt with nothing configured
doesn't always 404 - it can also answer 200 with an empty body - so both are treated as "nothing to
pull" the same way. Only a prompt with real content configured gets a local directory at all: once
a push (or a pull) leaves a prompt with no screens/insertion points left, its whole directory -
`metadata.json` and every `.liquid` file under it - is removed rather than left behind empty, so
the local file tree only ever shows a directory for a partial that's actually in use.

`triggers` (displayed as "Action Triggers") covers `GET /actions/triggers` and its per-trigger
bindings endpoints - which actions are bound to a trigger, and in what order. There's no id of its
own either, so (same as `mfa`/`prompts-partials`) each record gets a synthetic `trigger_id`
(`post-login`, `pre-user-registration`, ...) - see `triggersEntity.ts` - landing as
`tenants/<tenant>/triggers/<trigger-id>.json`. A pull writes one file for every trigger id the
Management API currently supports, even one with nothing bound (`bindings: []`), so the tenant's
full set of extensibility points is always visible locally. `event-stream` and
`custom-token-exchange` are excluded - both are bound through entirely different resources (Event
Streams, Token Exchange Profiles), not the generic trigger-bindings endpoint this entity wraps.

A trigger's `bindings` array is its live execution order. Reordering the array and pushing reorders
the live bindings; removing an entry unbinds it; adding an entry with just an `action.id` binds that
action fresh. This is separate from, and independent of, the additive binding offer that already
happens whenever a deployed action lists a trigger in its own `supported_triggers`
(`reconcileTriggerBindings.ts`'s `reconcileActionTriggerBindings`, run from `push`/`watch`/
generate's own `offerToImportCreated.ts`) - that reconciliation only ever adds a binding, never
reorders or removes one, and runs whether or not this tenant has ever pulled `triggers` locally. It
asks before binding (skippable via `push --yes`, or automatic during `generate --import`), and a
"yes" writes the refreshed, trimmed bindings straight into this same `triggers/<id>.json` file
afterward (confirmed with the user 2026-12-23 that generating, importing, and binding a brand-new
Action should be able to happen in one pass) - so that file never silently drifts out of sync just
because a binding happened outside of an explicit `pull`/`push` of `triggers` itself. The same
file's `unbindActionFromTriggers` (used by `deleteEntity.ts` - see `delete`'s own "Deleting an
Action" doc section) refreshes it the other way: every trigger an action is actually unbound from
as part of deleting it gets its local file rewritten too, before the action itself is deleted, for
the same reason - without this, a deleted action's `triggers/<id>.json` would keep showing it as
bound (or, once deleted, point at an action id that no longer exists at all).

`prompts-text` (displayed as "Prompts - Text") covers `/prompts/{prompt}/custom-text/{language}` -
translated/overridden text for a prompt's screens, by language. Unlike `prompts-partials`, this
applies to every prompt Auth0 supports (not just the partial-eligible ones), and the language half
isn't a fixed set either - it's the tenant's own `enabled_locales` (read via the `settings`
entity's `get()`, this project's first entity whose `list()` depends on another entity's data).
Records are addressed by a synthetic `id` of `<prompt>-<language>` (e.g. `login-en`), landing as
flat sibling files - `tenants/<tenant>/prompts-text/login-en.json`,
`tenants/<tenant>/prompts-text/login-es.json` - rather than a directory per prompt, since several
prompt names are themselves prefixes of others (`login` vs. `login-id`) and both a prompt name and
a language tag can contain hyphens (`brute-force-protection`, `pt-BR`); splitting an id back apart
(`promptsTextEntity.ts`'s `parsePromptsTextId`) always takes the _longest_ matching prompt name to
stay unambiguous. Pull/push only for now - no delete support yet (see
`agents/plans/013 Add prompts custom text.md`).

`prompts-settings` (displayed as "Prompts - Settings") covers plain `GET`/`PATCH /prompts` -
the third, unrelated operation group under that path (`tools/openapi/reference/prompts.md` also
lists a fourth, `prompts/rendering`, not modeled by any entity yet). A tenant-wide singleton, same
shape as `settings` itself (`isSingleton: true`, wired directly in `entityRegistry.ts` with no
separate combining file the way `prompts-partials`/`prompts-text` each need one) - just
`universal_login_experience`/`identifier_first`/`webauthn_platform_first_factor`, confirmed against
the SDK's own (oddly generic, un-prefixed) `GetSettingsResponseContent`/`UpdateSettingsRequestContent`
types, which turned out to exist despite every other search for a "Prompts"-prefixed type in the
installed SDK coming up empty. No `generate`/`validate` support yet.

`flow-vault-connections` (displayed as "Vault Connections") covers `/flows/vault/connections` -
the first of this project's three Flows-related entities, built in dependency order ahead of
`flows` and `forms` (see `agents/plans/021 Add Forms, Flows, and Vault Connectors.md`). A standard
collection, identified by `id`, with no `is_system`-style built-in records (unlike
`resource-servers`). `app_id` (which third-party service, e.g. `SALESFORCE`/`SLACK`/`AUTH0`, a
connection is for) is immutable once set - there's no app_id-less update, only app_id-specific
create variants. `setup` (the connector's own credentials) is fully write-only - none of
get/create/update ever echo it back, confirmed against the SDK's own types - so
`flowVaultConnectionsEntity.ts` restores a local record's `setup` onto whatever create/update
returns before it's written to disk, the same shape as `phone-provider`'s own `credentials`
restoration. A bulk pull writes the thinner shape `list()` actually returns (missing
`environment`); `pull --file` gets the fuller shape via `get()` instead - see
`management-api/flow-vault-connections/README.md`. The real delete constraint this entity has
(can't delete a connection a flow still references) is enforced by `deleteEntity.ts`'s own
`assertNoFlowReferencesConnection` - see `flows`' own paragraph below for how that scan works;
`validate` is wired up (`runValidate.ts`'s `SUPPORTED_ENTITIES`) with no entity-specific checks yet.
`generate`'s own "Vault Connection" type (see that section below) is built now, ahead of `flows`/
`forms`' own generate support - unlike those two, it needs no template content, just a name/app_id/
optional setup.

`flows` (displayed as "Flows") covers `/flows` - the second of this project's three Flows-related
entities, built after `flow-vault-connections` (a flow's actions can reference a vault connection
by id) and before `forms` (which references a flow by id). A standard collection, identified by
`id`, with no `is_system`-style built-in records. A flow's `actions[]` is a discriminated union per
connector type (confirmed against the SDK's own `FlowAction`), and several variants carry a
`connection_id` nested at whatever depth that action type happens to put it -
**this project deliberately keeps that id exactly as the API returns it, with no name resolution**
(confirmed with the user, 2026-12-16), unlike `auth0-deploy-cli`'s own handler, which converts it
to the connection's name on export and back on import. Same "store the identifier the API gave
you" choice already made for `grants`' own `client_id`/`audience`; the cross-tenant reference
problem this creates for `clone` is explicitly out of scope for now, deferred to plan 015's own
generic cross-entity reference mechanism. `list()` expands every record via `get()` before this
entity ever sees it - `GET /flows` alone is missing `actions` entirely (the flow's whole actual
behavior), confirmed as a real bug caught after a bulk pull was producing flows with no actions at
all, not assumed up front - see `management-api/flows/README.md`'s own note on the fix (ported from
`auth0-deploy-cli`'s own `FlowsHandler.getFlows`). The real delete constraint this entity has (can't delete a flow
a form still references) is enforced the same way `flow-vault-connections`' own constraint is:
`deleteEntity.ts`'s `assertNoFlowReferencesConnection` scans every local flow file's `actions[]`
(via `findNestedKeyValues`, a small generic recursive-object-scan utility - not the
reference-resolution mechanism itself, just an existence check) for a `connection_id` match before
letting a vault connection be deleted, on both the `--file` and orphan-scan `--entity`/`--all`
paths - same shape as that file's own `unbindIfAction` for actions/triggers; its own mirror,
`assertNoFormReferencesFlow`, does the same for a flow against local forms' `flow_id` now that
`forms` exists (see that entity's own paragraph below). `validate` is wired up with no
entity-specific checks yet. `generate`'s own `Flows` type (see that section below) is built now,
template-only (unlike `flow-vault-connections`' own blank-only "Vault Connections" type) -
resolving each flow template's own `connection_id` placeholders is exactly the same shape of
problem `assertNoFlowReferencesConnection` above already solves in reverse (existence-check vs.
substitution), both built on the same `findNestedKeyValues`/`replaceNestedKeyValues` pair.

`forms` (displayed as "Forms") covers `/forms` - the last of this project's three Flows-related
entities, built after `flow-vault-connections` and `flows` (a form's nodes can reference a flow by
id). A standard collection, identified by `id`, with no `is_system`-style built-in records.
Same "store the identifier the API gave you" choice as `flows`' own `connection_id` - a form's
`flow_id` values are kept exactly as the API returns them, no name resolution, same `clone`
deferral to plan 015. Unlike `flows`' own `connection_id` (at most one connector per flow seen so
far), a single form commonly references _several different_ flows at once (e.g. "Form > Change
Email with Verification" references four, by node) - `generate`'s own resolution step (see
`generate/entity-handlers/forms.ts`) has to prompt once per distinct existing value rather than
once per form, unlike `flows`' own single-answer shortcut. `list()` expands every record via
`get()` before this entity ever sees it, same fix and same reason as `flows`' own - `GET /forms`
alone is missing `messages`/`languages`/`translations`/`nodes`/`start`/`ending`/`style` entirely
(the form's whole actual content) - see `management-api/forms/README.md`. No cross-entity delete
constraint of its own -
nothing references a form by id, since forms sit at the top of this dependency order. `validate`
is wired up with no entity-specific checks yet.

`event-streams` (displayed as "Event Streams") covers `/event-streams` - a standard collection,
identified by `id`. All three destination types (`webhook`/`eventbridge`/`action`) are supported
for pull/push; an `action` destination's own `action_id` is kept exactly as the API returns it, no
name resolution - same "store the identifier the API gave you" choice as `flows`'/`forms`' own,
deferred to plan 015. A webhook destination's `webhook_authorization` secret
(`password`/`token`/`header_value`) isn't modeled by the installed SDK's own generated types at all
(hand-authored instead - see `management-api/event-streams/README.md`), but works with this
project's existing `##NAME##` placeholder convention (`keywordPlaceholders.ts`) with no
entity-specific code needed. Only a `webhook` destination can actually be changed via `update` -
an `eventbridge` or `action` destination's whole `destination` is dropped from the request body
rather than resent, confirmed by a real 400 against a real tenant (not just the published schema,
which claims otherwise for `action` - see same README's "Only a webhook destination can be changed
via update" section). Deleting one with an `action` destination also deletes that Action
(`deleteEntity.ts`'s `deleteEventStreamDestinationAction`, called from `commands/delete.ts`) -
unbound from the `event-stream` trigger first (`unbindActionFromTrigger`, since the generic
per-action unbind this project otherwise does deliberately skips that trigger - see
`reconcileTriggerBindings.ts`'s own `EXCLUDED_TRIGGER_IDS`), then removed entirely, through its own
local file if one still represents it locally. Confirmed with the user 2026-12-23, after a real
409 ("bound to a trigger") trying to delete the action directly - that trigger binding turns out to
be real, auto-created by Auth0 as a side effect of being referenced this way, which this project's
own `EXCLUDED_TRIGGER_IDS` had assumed wasn't the case. `deleteEntity.ts`'s
`describeActionReference` generalizes this same "why can't this action be deleted" check beyond
just event streams - it also names a `token-exchange-profiles/<name>.json` file still referencing
the action by name (that entity has no pull/push support or delete-time cascade of its own, unlike
event streams - see that generate handler's own comment - so this is a hard block only, telling the
user to clear the reference by hand), since `EXCLUDED_TRIGGER_IDS` skips the generic per-action
unbind for `custom-token-exchange` for the exact same reason it does for `event-stream`.
`assertActionNotReferenced` (deleteEntity.ts) uses it as a backstop for `--file`/the orphan-scan
modes; `delete`'s own `actions` file picker (`commands/delete.ts`'s `visibleFileNames`, by way of
its own `describeHiddenFromPickerReason`) uses it to hide every referenced action from its list up
front, each with its own reason, rather than offer one that would just 409 or assert. That same
picker-hiding generalizes to `resource-servers` too (confirmed with the user 2026-12-23, same shape
of request as the Actions case): an `is_system` record (see that entity's own paragraph below) can
never actually be deleted - the Management API itself refuses it with a clear error, no 409
involved - so `describeHiddenFromPickerReason` hides these from the picker the same way, with no
extra assert needed in deleteEntity.ts, since the live API's own refusal is already a clear enough
backstop for `--file`/the orphan-scan modes. See `docs/commands/delete.md`. `validate` already
had real checks wired up for this entity before this project's own pull/push system existed (a
legacy, `auth0-deploy-cli`-shape-compatible handler) - unlike `email-templates`' own mismatched
legacy directory, this one already reads the same `event-streams/<name>.json` shape either way, so
nothing needed to change there.

## `generate`

Builds new local tenant config files from a templates directory - useful for templating config for
a new client rather than pulling it from an existing tenant. No Management API client involved
(same as `validate`), so it works against either tenant type - it only reads the tenant's domain
from `.env` (for a `Client Grants` template's `audience`), and never writes to Auth0 itself **unless you
say so** (see the import offer below). See
[`docs/commands/generate.md`](../../docs/commands/generate.md) for usage and flags. Without
`--dir`, a templates checkout is assumed at `../auth0-templates/templates`, sibling to the current
project directory.

Prompts for an entity type, then a template of that type, then whatever that template needs
(`generate/entity-handlers/`) - one handler per `Actions`/`Action Modules`/`APIs`/`Applications`/
`Flows`/`Forms`/`Client Grants`/`Log Stream`/`Solution`/`Token Exchange` template type. Entity types
are listed alphabetically.

**Offers to import whatever it just wrote, one file at a time** (`generate/offerToImportCreated.ts`)

- every handler reports back exactly which local record(s) it created this run (never what it
  merely merged into an existing one - `Prompts - Partials`/`Prompts - Text`/`Error Page`/
  `Universal Login Template`/`Email Templates`/`Email Provider`/`Phone Provider` all report nothing, since none
  of their entities has a `create()` at all), and for each one whose
  entity actually supports import, prompts `Import "<entity>/<file>" now?`. Declining leaves the
  file as a normal new local record, pushable later the usual way (`push --import`); confirming
  authenticates (the one point `generate` touches the Management API at all, and only then) and
  calls the same `importSingleFile` `push --import` itself uses, reusing one authenticated client
  across every confirmed import in the same run rather than re-authenticating per file. Never
  sweeps in other, unrelated new local files this tenant might already have lying around - only
  exactly what this run just created, same "don't surprise the user" reasoning `push --import`
  already follows for its own one-or-all choice.

`APIs` (for `resource-servers`) prompts for a name and an identifier (audience URL), each defaulting
to the chosen template's own values, and writes `tenants/<tenant>/resource-servers/<name>.json`.
`Client Grants` (for `grants`) prompts for which local client the grant applies to, then whether it
should be able to create/delete users, substituting the tenant's own domain into the template's
`{{TENANT_DOMAIN}}` placeholder - this handler pre-dates `grants` being wired into
`entityRegistry.ts` as an entity (see that file's own history), so it previously had nothing to
push the file it generated anywhere; `generate > Client Grants` and `push --import` now work
together end to end.

Generating an `Actions` record also offers to wire up any local `action-modules` it should reference -
skipped entirely when none exist locally yet. A chosen module is added to the Action's `modules[]`
by name only, no version number, so push-time resolution
(`resolveActionModuleReferences.ts`) picks up whichever version is currently published latest.

`Flows` (for `flows`) is template-only, no blank path - confirmed with the user, 2026-12-16, same
reasoning as `Applications`' own exclusion (a flow's actions are too template-specific to scaffold
generically). Prompts for a name (defaulting to the template's own), then resolves any
`connection_id` the template's `flow.json` holds, **whatever its current value** (confirmed with
the user, 2026-12-16) - a hand-authored template can use `null` to mark "fill this in" (the
`auth0-templates` repo's own convention now, after fixing two near-duplicate flows that had
drifted onto different name-string placeholders - `"Auth0 Forms Connector"` vs. `"Forms
Connector"` - for what should've been the same connection), but a template built by pulling a real
flow straight from another tenant instead has _that_ tenant's own real connection id already in
place, just as invalid to reuse here; neither is special-cased; every real template so far needs
at most one connection anyway, so there's nothing a distinct existing value would disambiguate
between regardless of what it is. Finding any `connection_id` at all prompts once for which local
`flow-vault-connections` record the flow should use, then substitutes that connection's real id
everywhere a `connection_id` was found, regardless of its prior value
(`findNestedKeyValues`/`replaceNestedKeyValues` - `generate/entity-handlers/flows.ts`'s own
`resolveConnectionPlaceholder`, the write-side mirror of `deleteEntity.ts`'s own
`assertNoFlowReferencesConnection`). A template with no `connection_id` at all (e.g. "Flow >
Generate OTP & Send Email", which only uses Auth0's own built-in email-sending action) skips this
step entirely; one that needs a connection with none generated locally yet fails clearly rather
than writing a flow that references nothing real.

`Forms` (for `forms`) is template-only too, same reasoning as `Flows`. Prompts for a name
(defaulting to the template's own), then resolves every distinct `flow_id` the template's
`form.json` holds - unlike `Flows`' own single-answer `connection_id` resolution, a form commonly
references several _different_ flows at once (e.g. "Form > Change Email with Verification"
references four, by node), so each distinct existing value gets its own prompt against this
tenant's local `flows` records rather than one answer applied everywhere
(`generate/entity-handlers/forms.ts`'s own `resolveFlowPlaceholders`). Same "whatever the value
currently is" rule as `Flows`' own resolution - `null`, a flow's name, or a real foreign-tenant id
are all treated identically. A template needing a flow with none generated locally yet fails
clearly, telling you to generate or pull one first.

`APIs`/`Client Grants`/`Action Modules`/`Actions`/`Event Streams (Action)` each offer a "Blank"
choice alongside any real templates found for that type - see `docs/commands/generate.md` for what
each one prompts for, and why `Applications` is excluded. `Actions` always asks for the trigger first, which then narrows the Actions
offered to just that trigger (including "Blank"). The trigger list itself
(`BLANK_ACTION_TRIGGERS` in `generate/entity-handlers/actions.ts`) extends the id/version table
documented under the Action smoke-test section above with 4 more triggers
(`password-hash-migration`, `login-post-identifier`, `signup-post-identifier`,
`post-credential-validation`) needed to keep every real `auth0-templates` Action template reachable
through the picker - **none of those 4 are confirmed to have a working `@auth0/actions` smoke test
the way the rest of the table's entries are**, so a blank action scaffolded on one of them may not
have a smoke test available yet. The name prompt's suggested default (`[<Trigger Name>] [00]
Testing`) uses the same `[Trigger] Subname` shape `deriveActionName` already gives a
template-derived action, so a trigger stays legible from an action's local name alone either way.
Entering a name that already has an `actions/<name>` directory locally re-prompts immediately for a
different one, rather than failing after the trigger/template/modules questions that came before it.
The blank action's no-op `code.js` stub's handler function name (`onExecute<PascalCase(id)>`) was
confirmed against every real template in `auth0-templates` that has one, not assumed.

`Event Streams (Action)` only ever scaffolds an `action` destination, blank or templated alike, not
`webhook`/`eventbridge` (called out directly in its own picker label - both are still fully
pullable/pushable, just not something this flow builds interactively). The blank path prompts for a
name, one or more event types (a hardcoded list mirroring the live OpenAPI reference's own
`EventStreamSubscribeEventsEventTypeEnum` - see `generate/entity-handlers/eventStreams.ts`'s own
comment on why this one has no committed-reference cross-check test, unlike most hardcoded enum
lists in this project), and whether to enable it immediately. A real `Event Stream > <name>`
template (its own `event.json`, matching `flow.json`'s/`form.json`'s own one-file-per-template
convention) is instead taken close to verbatim - subscriptions and status as-is, only
`destination.configuration.action_id` ever resolved, since a template's own value there is only
ever a friendly suggested name (e.g. `"User Created Event Stream Action"`), never a real id (see
below for why one's always needed immediately). A template with any destination type other than
`action` fails clearly instead of silently dropping it.

Either way, resolving the destination Action looks for one already-imported local Action (only
ones with a real `id` on disk already - an `action_id` reference needs one to exist) whose name
exactly matches the template's own suggestion, using it with no prompt at all when one does (same
"a same-named entry overrides" precedent `Universal Login Template`'s own built-in/external merge
already set). Otherwise it's the usual choice: pick any other already-imported local Action, or
"Generate a new blank Action" right then and there, on the `event-stream` trigger (the same
trigger/version `generate`'s own standalone `Actions` type already offers) - defaulting its name to
the template's own suggestion when there is one, or the generic `[Event Stream] <name>` shape
otherwise. Picking "Generate a new blank Action" is the one place this handler breaks from
`generate`'s otherwise file-only norm (see `offerToImportCreated.ts`'s own comment on that norm) -
it imports the new Action immediately, right there in the same flow, rather than leaving it as a
local-only draft the way a standalone blank Action normally is (it still deploys on import either
way now - see the "actions" entity's own `publishAfterWrite` - but every other Action import still
goes through generate's usual "Import this now?" confirm first; this one can't wait for that, since
there's no placeholder an `action` destination could reference instead of a real, live id).
`all_changes_deployed: true` (passed through `writeAction`'s own optional flag) is what also marks
it live/bound-ready the moment it's written, before import even runs. No trigger-binding
reconciliation needed afterward - `event-stream` is one of `reconcileTriggerBindings.ts`'s own
`EXCLUDED_TRIGGER_IDS`, since this destination id _is_ the whole binding; the generic bindings
endpoint never comes into it.

`Prompts - Partials` (for `prompts-partials`, see `pull`'s own section above) is the one entity
type with built-in defaults - prompts for a screen, then for an insertion point, and writes an
empty `.liquid` file at the right place (`tenants/<tenant>/prompts-partials/<prompt>/<screen>/
<insertion point>.liquid`) ready to edit; nothing presentational to generate generically, so it's
scaffolding only. Unlike every other type, a generated partial merges into whatever's already
local for that prompt rather than refusing because the directory already exists - re-running
`generate > Prompts - Partials` to add another insertion point to a prompt you're already working
on is the normal workflow, not a mistake. If a templates directory is also present and defines its
own `Partial > <screen> > <name>` entry (the real external `auth0-templates` repo's own naming
convention for a hand-authored bundle of one or more real `.liquid` files, e.g.
`Partial > Signup > Required fields` - unrelated to, and unaffected by, this picker's own displayed
label, since this project doesn't control that repo's directory names), it's offered alongside the
built-in insertion points for that screen; a same-named entry overrides the matching built-in
rather than showing both. Picking an existing insertion point that already has local content
prompts to overwrite rather than silently clobbering it.

`Prompts - Text` (for `prompts-text`, see `pull`'s own section above) is also built-in - prompts
for a prompt (from the fixed list `prompts-text` itself validates against), a language code, a
screen (filtered to the ones that actually belong to the chosen prompt, via a hand-sourced mapping

- see `agents/skills/update-prompt-screens-mapping.md`; falls back to every known screen name for a
  prompt the mapping doesn't cover), and a text key (free text - there's no enum for this one; Auth0
  only documents key names as prose on a docs page, not in the OpenAPI schema), then writes a blank
  placeholder at
  `tenants/<tenant>/prompts-text/<prompt>-<language>.json` ready to fill in. Unlike
  `Prompts - Partials`, this one does make a live, read-only call to the tenant the first time it
  generates a given prompt/language pair - custom text's `PUT` replaces the whole prompt/language
  rather than merging screens in, so generating a blank scaffold for a pair that already has real
  content configured would silently wipe it out on the next push. The check fails loudly instead
  (pointing at `pull --file` to get the real content) rather than generating anything in that case.
  Once a local file exists for a prompt/language, later runs skip the live check and just merge the
  new key in, same merge-not-refuse behavior as `Prompts - Partials`; picking a key that already has
  local content prompts to overwrite rather than silently clobbering it.

`Universal Login Template` (for `branding-ulp`, also covered under `pull`) also has two built-in defaults, so
generating a tenant's first Universal Login template needs no templates directory either (confirmed
with the user 2026-12-23 that these are two genuinely separate choices, not the same thing under
two names - a stale comment and this very paragraph once both called the bundled "Starter" content
"Blank", which it never was):

- **"Blank"** - nothing beyond the two placeholders Auth0 actually requires
  (`{%- auth0:head -%}`/`{%- auth0:widget -%}`).
- **"Starter"** - copied from `auth0-templates`' own `ULP Template > Starter`: the same two
  placeholders plus a small debug `console.log` naming the current prompt/screen, handy while first
  wiring a tenant up.

If a templates directory defines its own `ULP Template > <name>` entry (reading its content via the
same `universal_login.json` → `body` pointer convention `auth0-templates` already uses, e.g.
`ULP Template > Dev panel`), it's offered alongside both built-ins; a same-named entry (matched by
label, e.g. a real external `ULP Template > Starter`) overrides the matching built-in. Since this
entity is a singleton (one template per tenant), picking anything when local content already exists
prompts to overwrite rather than refusing.

`Custom Domains (Auth0-managed)` (for `custom-domains`, also covered under `pull`) is the fourth
built-in type - prompts only for the domain name and writes
`tenants/<tenant>/custom-domains/<domain>.json` with just `domain` and `type: "auth0_managed_certs"`,
the two fields `POST /custom-domains` requires. Only the Auth0-managed certificate type is
offered here - a self-managed one needs its own certificate/key uploaded out of band, which doesn't
fit a generated "basic structure." If a file for that domain already exists locally, generating it
again prompts to overwrite rather than refusing. Run `push --import` afterward to actually create it
on the tenant - see `push`'s own section below for what that shows you once it has.

`Error Page` (for `pages`, also covered under `pull`) is the fifth built-in type - prompts for one
choice, HTML template or redirect URL, matching the entity's own two mutually-exclusive modes (see
`pull`'s own section above for how that's signaled - purely by whether a local `error-page.liquid` sidecar
exists, no separate "mode" field). Choosing the HTML template writes a bundled starter
(`tenants/<tenant>/pages/error-page.liquid`, a plain HTML page using Auth0's real error-page variables with
every one of them run through Liquid's `escape` filter, so it also passes
`validate`'s XSS checks for this entity out of the box) alongside
`tenants/<tenant>/pages/error-page.json` with just `show_log_link: true`. Choosing the redirect URL
writes only `error-page.json` (`show_log_link: true`, nothing else) - `url` is deliberately never
written here, since it's always recomputed at push time from `.auth0vant.json`'s
`deployed_app_base_url` (`errorPageUrlResolver.ts`); a note is printed either confirming what it'll
resolve to or warning that nothing's configured yet. Switching an existing record from HTML to
redirect-URL mode removes the stale `error-page.liquid` sidecar explicitly, since nothing else would -
leaving it behind would silently keep the record in HTML mode regardless of the choice just made.
If a local record already exists, generating again prompts to overwrite rather than refusing.

`Email Templates` (for `email-templates`, also covered under `pull`) is the sixth built-in type -
prompts for one of the fixed 14 template names (each shown with a human-friendly label alongside
its machine name, e.g. "Welcome Email (welcome_email)" - see `EMAIL_TEMPLATE_DISPLAY_NAMES` in
`emailTemplatesEntity.ts`), then a subject line, and writes
`tenants/<tenant>/email-templates/<template name>/metadata.json` (`subject`, a blank `from` ready
to fill in, `syntax: "liquid"`, `enabled: true`) alongside
`tenants/<tenant>/email-templates/<template name>/body.liquid` - a short, simple starting body per
template (not Auth0's own styled default), with a leading Liquid comment naming that template's own
variables (e.g. `verify_email`'s `{{ url }}`, `reset_email_by_code`'s `{{ code }}`) - see
`DEFAULT_BODIES` in `generate/entity-handlers/emailTemplates.ts` for the full set and its own
sourcing notes (two of the 14 - `mfa_oob_code`/`async_approval` - aren't documented by Auth0 at all;
their variables there are inferred/community-sourced, flagged as such). Unlike
`Prompts - Partials`, generating a brand-new template does make a live, read-only check against
the tenant first (the same reasoning as `Prompts - Text`'s own check) - a `PUT` replaces the whole
template, so
scaffolding one the tenant already has real content for would silently wipe it out on the next
push; the check fails loudly instead (pointing at `pull --file` to get the real content). Once a
local file exists for a template name, later runs skip the live check and update the subject (and
`enabled`) in place without touching whatever's already in `body.liquid`.

`Email Provider` (for `email-provider`, also covered under `pull`) is the seventh built-in type -
prompts for one of the 10 provider names (the SDK's own `EmailProviderNameEnum` - `mandrill`,
`sendgrid`, `resend`, `sparkpost`, `mailgun`, `ses`, `smtp`, `azure_cs`, `ms365`, `custom`), a
default "from" address, then whichever credential fields that provider needs (`CREDENTIAL_FIELDS`
in `generate/entity-handlers/emailProvider.ts` - confirmed against the SDK's own
`EmailProviderCredentialsSchema` union; `custom` is Action-backed and needs none at all). A secret
field (an API key, `smtp_pass`, a connection string, ...) always becomes a `##NAME##` placeholder
(`keywordPlaceholders.ts`), never typed in directly - no confirm prompt asking first (confirmed with
the user 2026-12-16), just a prompt for the env var name itself; re-running this over a field
that's already a placeholder keeps it exactly as it is instead of asking for a new one. Same live-
check-before-scaffolding-blank reasoning as `Email Templates`/`Prompts - Text` for a brand-new record;
unlike `Email Templates`' subject-only regenerate, re-running this over an existing local file
re-asks every non-secret field, since there's no large hand-authored body to preserve around it.
Every `##NAME##` placeholder this run writes gets a blank stub in `tenants/<tenant>/.env` right
away (`checkPlaceholderEnvValues`, the same pre-flight check `push --import` already runs, just
called here too) - so the env var is visible to fill in immediately rather than only the first
time this file is pushed or imported.

`Phone Templates` (for `phone-templates`, also covered under `pull`) is the eighth built-in type -
prompts for one of the 5 fixed template types (each shown with a human-friendly label alongside
its machine type, same treatment as `Email Templates`' own picker - see `TEMPLATE_INFO` in
`generate/entity-handlers/phoneTemplates.ts`), then an optional default "from" phone number, and
writes a short default body using the confirmed `{{ code }}` variable for
`otp_verify`/`otp_enroll`/`change_password` (sourced from Auth0's own phone-template docs;
`blocked_account`/`password_breach` get an informational-only default - the latter isn't documented
by Auth0 at all, same gap as `Email Templates`' own `mfa_oob_code`/`async_approval`). Unlike every
other built-in generate type covered above, this one's entity has a real `create()` (a real
collection, not a singleton or a fixed-name set) - a brand-new template genuinely has no `id` yet,
so it's reported back like any other new record (`APIs`/`Client Grants`/...) and offered for import, rather
than silently merged in. Same live-check-before-scaffolding reasoning as the rest - Auth0 only
allows one template per type per tenant in practice, so scaffolding a second one for a type the
tenant already has would conflict with it; re-running over an existing local file preserves its
body as-is (same "don't clobber hand-authored content" reasoning as `Email Templates`' own
subject-only regenerate), only re-asking the from address.

`Phone Provider` (for `phone-provider`, also covered under `pull`) is the ninth built-in type -
prompts for one of the 2 provider names (`twilio`/`custom`, the SDK's own `PhoneProviderNameEnum`),
whichever credential field that provider needs (just `auth_token` for `twilio`; `custom` is
Action-backed and needs none, confirmed against the SDK's own `TwilioProviderCredentials`/
`CustomProviderCredentials`), then its `configuration` - at least one delivery method (`text`/
`voice`, asked one at a time rather than parsed from free text since there's no multi-select
prompt) and, for `twilio` specifically, an Account SID (required) plus an optional default "from"
number and Messaging Service SID. The one credential field always becomes a `##NAME##` placeholder,
same no-confirm-first treatment as `Email Provider`'s own secret fields (and the same "keep an
existing placeholder as-is on regenerate" behavior). Same live-check-before-scaffolding and
no-`create()`/reports-nothing reasoning as `Email Provider` - Auth0 only allows one phone provider
per tenant in practice, so scaffolding one for a tenant that already has one would conflict with it
on the next push.

`Vault Connections` (for `flow-vault-connections`) is the tenth built-in type - prompts for a name,
then one of the 20 `app_id` values the SDK's own `CreateFlowsVaultConnectionRequestContent` union
supports. Only `AUTH0` gets a real `setup`: it ties the connection to one of this tenant's own
locally-present clients (prompting to pick one, the same "read local clients, select one" shape
`Client Grants` already uses), an audience (defaulting to this tenant's own Management API,
`https://<domain>/api/v2/`), and the client's secret as a `##NAME##` placeholder (same no-confirm-
first treatment as every other secret field here). Every other `app_id` is written with no `setup`
at all - a real, valid "uninitialized" create variant for all 20 (confirmed against the SDK's own
types) - since finishing one of those needs a real OAuth/API-key handshake only Auth0's own
dashboard can walk a user through. No live-tenant check first (unlike `Phone Provider`/`Email
Provider`) - Auth0 allows any number of vault connections per tenant.

See `docs/commands/generate.md` for the `Solution > ...` template's `solution.json` format
(ordering, optional entries, the no-`solution.json` subdirectory fallback).

## `push`

Requires a `PUSH` or `DELETE` tenant (`bootstrapTenant`'s `requireWriteAccess`) - rejects a `PULL`
tenant before building a client at all. Tenant types form a hierarchy, each one allowing
everything the one before it does (`PULL` → `PUSH` → `DELETE`), so a `DELETE` tenant can do
everything `push` does too. A local file with no value under the entity's id field is "new" (see
[`docs/commands/push.md`](../../docs/commands/push.md)) - enforced by `pushEntity.ts`'s own
`requireIdentifier`.

See [`docs/commands/push.md`](../../docs/commands/push.md) for usage and flags. One detail worth
calling out here: when more than one entity type is involved in an `--import`, they're imported in
dependency order - `ENTITY_REGISTRY`'s own registration order (today: `action-modules` before
`actions`, since an action's module reference only resolves once that module already exists and
has a published version - see `resolveActionModuleReferences.ts`) - regardless of the order
`--entity` was given in.

Importing a new `custom-domains` file's DNS-record notice (see
[`docs/commands/push.md`](../../docs/commands/push.md)) comes straight from the create response's
own `verification.methods` - no need to open the local file just to find it.

**Every import goes through a pre-flight secret/placeholder check first**
(`importPreflight.ts`, shared with `generate`'s own "import this now?" offer - see `generate`'s
own section above) - `keywordPlaceholders.ts`'s `resolvePlaceholders` hard-throws the moment any
`##NAME##` has no real value set in a tenant's `.env`, which is correct right before the actual
create/update call (never silently send a blank secret), but a poor first thing for a user to hit:
it would otherwise crash the whole import instead of saying clearly what to fill in. So before
calling the API for one file: for an `entity.hasSecrets` entity (`actions`/`action-modules`), any
`secrets[]` entry with no value at all yet (not even a `##NAME##` placeholder) prompts to scaffold
one, asking for the env var name (default: the secret's own name, uppercased); then, whatever
`##NAME##` placeholders end up referenced (old ones and any just scaffolded) are checked against
`.env` - a missing one gets a blank stub added (same mechanism `clone` already uses for its own
copied-over placeholders - see `pendingPlaceholders.ts`) and a warning naming every var that still
needs a real value, and that one file is skipped for this run (not attempted anyway, which would
just hit the hard throw) rather than aborting the whole batch. Re-running import once the `.env`
values are filled in picks it back up normally. `--yes` (see `push`'s own flag below) also skips
the secret-placeholder-scaffold prompt here, always declining it - there's no way to supply an env
var name non-interactively, so "don't ask" can only ever mean "don't scaffold."

`--delete` and `--changed-only` are declared (matching `003 Restructure.md`'s planned flags) but
not implemented yet (see [`docs/commands/push.md`](../../docs/commands/push.md)); deleting records
now lives in its own `delete` command instead, gated behind its own tenant type rather than a flag
on a `PUSH` tenant.

`.auth0vant.json`'s `push.settings.unwritableFlags` (see `docs/commands/push.md` for the format)
lists tenant flags that Auth0 rejects on write for this specific tenant only (not the universal,
schema-level restrictions already filtered in `removeUnwritableTenantFlags` - see
`packages/core/src/management-api/settings/flags.ts`), so they shouldn't be hardcoded for every
tenant. Each one is stripped from `flags` right before a settings push (`entityRegistry.ts`'s
`beforeUpdate`, `settingsFlagsConfig.ts`).

## `report`

Never writes to Auth0 - every report only ever reads what's already local, except `tenants`
(below), which also tries a live, read-only client-credentials token request per tenant. Prints via
`cli-table3`, not raw Markdown pipes.

See [`docs/commands/report.md`](../../docs/commands/report.md) for usage, flags, which reports
support saving to a file, and what each report covers.

The **Tenants** report's "ready" check reuses the exact same on-disk token cache
(`tenants/<name>/.management-token.json`) every other command does, so a token this confirms is
the same one a real command would reuse next rather than wasting a fetch.

A saved report's content is plain Markdown; the terminal view is a real bordered table instead -
see `report/reports/clients.ts` and `report/reports/userSchema.ts` for where each one's content is
actually built.

## `fix`

One nested subcommand per kind of fix - see [`docs/commands/fix.md`](../../docs/commands/fix.md)
for what each one does, its flags, and which one (`client-grant-scopes`) calls the Management API
directly instead of only touching local files.

`demo fix app-urls` adds the same callback/logout/origin URLs `entityRegistry.ts`'s
`clients.afterCreate` adds for a brand-new client on import, applied here to clients that already
exist locally. The dev/deployed URLs themselves are project-wide settings, independent of which
tenant you pick (see the root README's "Project config").

## `delete`

Permanently deletes records from Auth0 - the only command that does. Requires a `DELETE` tenant
(`bootstrapTenant`'s `requireDeleteAccess`) - rejects anything else, including a `PUSH` tenant,
before building a client at all; `init` or a hand edit to `tenant_type` in
`tenants/<name>/.auth0vant.json` is what makes a tenant eligible.

See [`docs/commands/delete.md`](../../docs/commands/delete.md) for usage, flags, and what "can
actually be deleted" excludes (singletons, `prompts-partials`, `email-templates`,
`mfa`/`branding`/`attack-protection`).
Internally: orphan-scanning for `--entity`/`--all` is `deleteEntity.ts`'s `planRemoteDeletion`; a
local file whose own id isn't live either is left alone and reported as a count, not deleted.
`prompts-partials`/`email-templates` have no DELETE endpoint - "removing" a prompt's partials or an
email template is pushing blank content instead (`entityRegistry.ts`'s `deleteByBlanking`).
`--entity`/`--all` still exclude every singleton, `email-provider`/`phone-provider` included,
regardless - there's no `list()` to orphan-scan against either way - but `email-provider --file`/
`phone-provider --file` are the two singletons whose local-file removal also calls a real remote
delete (see `pull`'s own section above for why each is the exception).

## `token`

Prints a tenant's management API token - a thin wrapper around `bootstrapTenant`'s own token
fetch/cache path (`resolveTenantDirectory` plus `getClientCredentialsToken`'s own
`TokenCache`), without building a full `Auth0ManagementApiClient` around it, since nothing else
here ever needs one. See [`docs/commands/token.md`](../../docs/commands/token.md) for usage,
flags, and why it has no tenant-type gate.
