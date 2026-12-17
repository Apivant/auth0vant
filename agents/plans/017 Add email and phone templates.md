# 017 Add email and phone templates

## Original prompt

Previous plans for adding entities that might have good information for this:

- `agents/plans/009 Add universal login template and partials.md`
- `agents/plans/008 Add tenant settings entity.md`
- `agents/plans/006 Add all API entities.md`
- `agents/plans/011 Add branding theme, text, and custom domains.md`
- `agents/plans/012 Add APIs (resource servers) and grants.md`

We're going to be adding functionality for the following, using the references here `tools/openapi/reference/*`

- Email templates
- Email provider
- Phone template
- Phone provider

Potentially relevant deployment logic may be in the Deploy CLI files:

- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/*`

Please ask if there are any non-standard deployment patterns in the deploy CLI before moving forward.

Make sure to address all commands provide by this package (but ask if there are parts that seem unclear or don't apply):

- `validate`
- `clone`
- `generate` 
- `delete`

Notes about the email templates:

- The templates themselves are Liquid and should be saved with that file extension
- The code file for each of the templates should be inferred by default but allowed to be defined
- The OpenAPI tooling for this project should be able to provide a valid list of email templates

---

## Agent notes

This project added four new entities - `email-templates`, `email-provider`, `phone-templates`,
`phone-provider` - following the established `management-api/<entity>/` +
`packages/tenant-config/src/entityRegistry.ts` pattern, each with `pull`/`push`/`clone`/`delete`
support and a `generate` handler. All four are now registered, tested, and documented.

Previous plans referenced for precedent (still worth reading first for a new entity):

- `agents/plans/009 Add universal login template and partials.md`
- `agents/plans/008 Add tenant settings entity.md`
- `agents/plans/006 Add all API entities.md`
- `agents/plans/011 Add branding theme, text, and custom domains.md`
- `agents/plans/012 Add APIs (resource servers) and grants.md`

---

**Agent notes:**

Audience: an agent resuming this work (or building the next similar entity) with no prior
conversation history. This isn't documentation of what exists (read the code for that) - it's the
state as of this implementation pass (2026-12-16), the decisions made and why, and what's still
open. Re-read the actual files before acting on anything below.

## Decisions confirmed with the user (2026-12-16), before or during the work

1. **Chunking order**: email templates, then email provider, then phone templates, then phone
   provider - one chunk at a time, checking in after each, per this project's usual workflow.
2. **`"phone template"`/`"phone provider"` target resolved to the newer `branding/phone/*`
   resource**, not the older `guardian/factors/phone/*` surface this project's existing
   `mfa-phone-*` modules already cover. Confirmed via the installed SDK directly
   (`client.branding.phone.templates`/`.providers`) - the two are genuinely separate REST paths.
   The Guardian-factors module's own gaps (`templates`, `selected-provider`, `providers/twilio`)
   were explicitly left alone as a separate, smaller follow-up if ever wanted.
3. **No per-record code-file path override** for email templates - inferred only
   (`<template-name>.liquid`), dropping the plan's original "allowed to be defined" ask after
   discussion; revisit later if a real need comes up.
4. **A singleton with a real `DELETE` endpoint should actually wire it up for `--file`** -
   `email-provider` was the first case of this (every other singleton here has no real delete at
   all), requiring a small, deliberate change to `deleteEntity.ts`'s generic `deleteSingleFile` (see
   "Cross-cutting framework changes" below). `phone-provider` later hit the identical situation and
   reused the same mechanism without needing to ask again.
5. **`generate`'s email provider support should be "full"**: all 10 provider names, prompting the
   right credential fields per type, rather than a simpler smtp/sendgrid-only version or skipping
   `generate` for this entity entirely.
6. **A secret credential field should never ask "placeholder or literal?" first** - it always
   becomes a `##NAME##` placeholder, just prompting for the env var name. This was a direct
   correction mid-session (the first pass for `email-provider` *did* ask first); `phone-provider`'s
   own generate handler was built with this baked in from the start.
7. **Existing `validate` handlers for `email-templates` stay out of scope** - that machinery reads
   an old `auth0-deploy-cli`-exported `emails/<type>.json` directory shape (via `@auth0/
   auth0-checkmate`), unrelated to this project's own new `email-templates/<name>/metadata.json` +
   `body.liquid` pull/push shape. Left alone rather than migrated, unlike `"actions"`'s own
   validate handler, which already reads the new shape.

## Built 2026-12-16 - Email Templates

- `packages/core/src/management-api/email-templates/` - `get`/`create`/`update` (no `delete` - the
  API has none; `codeField: "body"`, `.liquid` extension). `EMAIL_TEMPLATE_NAMES` (the fixed
  14-value enum) lives in `packages/tenant-config/src/emailTemplatesEntity.ts`, tested against
  `tools/openapi/reference/emailTemplates.md`'s own generated Enums section directly (never the
  gitignored `.cache/`), per `.claude/rules/openapi-entity-sync.md`.
- **Non-standard quirks, confirmed against `auth0-deploy-cli`'s actual current source, not
  memory**: a template that's never been configured 404s on `GET` (skipped during a bulk pull,
  same treatment as `prompts-partials`' own unconfigured state); `async_approval` specifically
  403s instead when the tenant doesn't have that feature enabled - treated the same way, as "not
  configured." Push always tries `update()` (`PUT`) first and only falls back to the real
  `create()` on a 404 - `pushEntity.ts`'s `isExistingRecord` always sees this entity's
  `identifierField` (`template`) already present on any local file, so a plain registry `create`
  would be unreachable dead code.
- `generate > Email Template`: a 14-way picker, each shown with a human-friendly label alongside
  the machine name (e.g. `"Welcome Email (welcome_email)"` - `EMAIL_TEMPLATE_DISPLAY_NAMES`,
  reusing Auth0's own display names already vendored via `@auth0/auth0-checkmate`'s
  `EMAIL_TEMPLATES_NAMES` constant for 10 of the 14, hand-confirmed via Auth0's docs/community
  posts for the other 4 that package doesn't cover). Each template also scaffolds a short,
  functional default body (`DEFAULT_BODIES` in `generate/entity-handlers/emailTemplates.ts`) using
  the real confirmed Liquid variable(s) for that template (`{{ url }}`, `{{ code }}`, etc.,
  sourced from `supported-liquid-syntax`/`email-template-descriptions` docs pages) plus a blank
  `from` field - two of the 14 (`mfa_oob_code`/`async_approval`) aren't documented by Auth0 at all,
  flagged as such in both code comments and the README rather than silently guessed.

## Built 2026-12-16 - Email Provider

- `packages/core/src/management-api/email-provider/` - full CRUD, including a **real `DELETE`**
  (confirmed via the installed SDK's own `client.emails.provider.delete()`, not
  `auth0-deploy-cli`'s own comment claiming otherwise - that comment turned out to be stale/wrong).
  `get()` always requests every field explicitly - a bare `GET` only returns `name`/`enabled` by
  default, silently omitting `credentials`/`default_from_address`/`settings` otherwise.
- `packages/tenant-config/src/emailProviderEntity.ts`: same "try `update()` first, `create()` on
  404" shape as email templates. `credentials` is write-only (a create/update response never
  echoes the actual secret back, only non-secret identifying fields like `smtp_host`) - what was
  just sent is merged back over the response before anything is written locally, same reasoning as
  actions' own `secrets[].value` handling, just for a flat object instead of an array.
- **Push-side fix (user-reported)**: a blank credential sub-field is stripped, and `credentials` is
  omitted from the request *entirely* (not even `{}`) when nothing real is left in it. Confirmed as
  real Auth0 API behavior, not just tidiness - `PATCH /emails/provider` only preserves existing
  credentials when the field is left out of the request altogether; sending it at all (even blank)
  resets them. Backed by a real, previously-reported issue in Auth0's own Terraform provider
  (`auth0/terraform-provider-auth0#1377`, fixed by `#1411` doing exactly this same omission). So
  editing just `default_from_address`/`enabled` no longer risks clearing out a configured API key.
- `generate > Email Provider`: all 10 provider names (`mandrill`/`sendgrid`/`resend`/`sparkpost`/
  `mailgun`/`ses`/`smtp`/`azure_cs`/`ms365`/`custom`), prompting the right credential fields per
  type (`CREDENTIAL_FIELDS` in `generate/entity-handlers/emailProvider.ts`, confirmed against the
  SDK's own `EmailProviderCredentialsSchema` union). A secret field always becomes a `##NAME##`
  placeholder (no confirm-first prompt - see decision 6 above); regenerating over a field that's
  already a placeholder keeps it as-is instead of asking for a new one. Every placeholder this run
  writes gets a blank stub in `tenants/<tenant>/.env` immediately (`checkPlaceholderEnvValues`, the
  same pre-flight check `push --import` already ran, just called here too - a direct response to
  the user asking for exactly this).

## Built 2026-12-16 - Phone Templates

- `packages/core/src/management-api/phone-templates/` - `/branding/phone/templates`, a **real
  collection** (real `list()`, real server-assigned `id`), unlike email templates - no fixed-name
  synthesis or inverse update-then-create handling needed. `type` (one of the fixed `otp_verify`/
  `otp_enroll`/`change_password`/`blocked_account`/`password_breach` values) is just a normal
  field, used only for this project's own `fileName` since Auth0 only allows one template per type
  per tenant in practice (confirmed via `auth0-deploy-cli`'s own `PhoneTemplatesHandler`, which
  falls back to `update()` on a 409 from exactly this constraint).
- Read-only metadata (`channel`/`customizable`/`tenant`, plus `type` itself on update - immutable
  once created) stripped before any write; `content.syntax` (update-only read-only, confirmed via
  the SDK's own `PartialPhoneTemplateContent` type having no room for it at all) and a blank
  `content.from` (API-rejected as `""`) dropped too - all confirmed via `auth0-deploy-cli`'s actual
  current source, not independently re-verified against a live tenant.
- `generate > Phone Template`: 5-way picker with friendly labels (same treatment as Email
  Template's), a default body using the confirmed `{{ code }}` variable for `otp_verify`/
  `otp_enroll`/`change_password` (`blocked_account`/`password_breach` get an informational-only
  default; `password_breach` isn't documented by Auth0 at all). Unlike every other entity built
  this session, this one's registry entry *does* define a real `create()` - a brand-new record
  here genuinely has no `id` yet, same as any other normal collection, so it's correctly reported
  back for import.

## Built 2026-12-16 - Phone Provider

- `packages/core/src/management-api/phone-provider/` - `/branding/phone/providers`, same
  list-based shape as phone templates (real `list()`/`id`, no fixed path).
- `packages/tenant-config/src/phoneProviderEntity.ts` **treats it as a singleton anyway** (one
  local file, matching `email-provider`'s own convention), even though the underlying API has no
  fixed path. Since there's no dedicated "get the current one" endpoint - only `list()`, which
  just answers `[]` when nothing's configured - `getPhoneProviderRecord` **synthesizes the same 404
  shape** a dedicated endpoint would throw, so the generic singleton-pull handling every other
  singleton already uses works here unchanged.
- Same real-`DELETE` exception as `email-provider` (decision 4 above) - `delete --file` actually
  removes it from the tenant.
- `credentials` is **fully** write-only here, more so than `email-provider`'s own - none of the
  SDK's response types (`Get`/`Create`/`UpdateBrandingPhoneProviderResponseContent`) carry a
  `credentials` field at all, not even a masked subset - so what was sent is restored wholesale
  after a write, not merged field-by-field.
- **Deliberately different from `email-provider`'s own credential-cleaning**: an empty
  `credentials` object is *never* collapsed to "omit the whole key," because the `custom`
  provider's own credentials shape is legitimately `{}` (Action-backed, confirmed via the SDK's own
  `CustomProviderCredentials`, an empty interface) - a complete, real value, not something missing.
  Only individual blank string sub-fields are stripped.
- `generate > Phone Provider`: `twilio`/`custom` picker, the one secret field (`auth_token` for
  twilio) gets the same no-confirm-first placeholder treatment as email provider, delivery methods
  (`text`/`voice`) asked one at a time via `confirm()` since no multi-select prompt exists, plus
  Twilio's own required Account SID and optional default-from/Messaging-Service-SID fields.

## Cross-cutting framework changes

- **`deleteEntity.ts`'s `deleteSingleFile`** - previously *always* skipped the remote delete call
  for any singleton, unconditionally (no singleton had a real delete endpoint before this plan).
  Extended so a singleton with `entity.delete` defined (`email-provider`, then `phone-provider`)
  actually calls it via `--file`, passing `""` as the id the same way every other singleton closure
  already ignores that argument. `--entity`/`--all` orphan-scanning still excludes every singleton
  regardless - there's still no `list()` to scan against either way. Also updated the stale
  assertion message in `commands/delete.ts` that used to claim "there's never anything to delete
  remotely" for a singleton, which was no longer true.
- **`commands/delete.ts`/`pull.ts`/`push.ts`'s "Which file?" picker** (user-reported) - the bare
  interactive fallback used to always prompt even when there was only one candidate file to choose
  from, which is *always* true for any singleton (`email-provider`/`phone-provider` included) and
  sometimes true for an ordinary entity with just one local file. Fixed in all three commands to
  skip straight to the one file when `fileNames.length === 1`.

## Open for later / explicitly deferred

- `branding/phone/templates`' and `branding/phone/providers`' own `reset`/`test` endpoints aren't
  wired in (resets a template to Auth0's default content; sends a real test SMS/voice/email
  notification) - same "deferred, not designed" reasoning as `branding-themes`' own un-wired
  `DELETE`. Note there's no equivalent "send a test email" endpoint for `email-provider` at all
  (confirmed - unlike the phone side, this is a dashboard-only feature, nothing to wire up).
- The existing Guardian-factors `mfa-phone-*` module's own gaps (`templates`, `selected-provider`,
  `providers/twilio`) are untouched - a separate, smaller piece of work if ever wanted (decision 2
  above).
- `email-templates`' existing `validate` handler (checkmate-based, old deploy-cli export shape)
  was deliberately left unmigrated to the new pull/push shape (decision 7 above) - revisit if/when
  `validate` is meant to run generally against this project's own format rather than only
  deploy-cli-exported directories.
- A few template-specific Liquid variables are genuinely undocumented by Auth0 and were flagged
  rather than guessed: `mfa_oob_code`/`async_approval` (email templates) and `password_breach`
  (phone templates). Worth re-checking Auth0's docs periodically in case they're ever published.
