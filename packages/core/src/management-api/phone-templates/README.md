# Phone Templates

One file per Management API endpoint (`get-phone-template.ts`, `list-phone-templates.ts`,
`create-phone-template.ts`, `update-phone-template.ts`, `delete-phone-template.ts`), each a
near-literal mirror of its docs page: https://auth0.com/docs/api/management/v2/branding

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to phone templates.

## Not the Guardian/MFA phone sub-resource

This is `/branding/phone/templates` - a newer, full-CRUD resource (create/get/list/update/delete),
distinct from `/guardian/factors/phone/templates` (the older Guardian-factors surface this project's
existing `mfa-phone-*` modules already cover). Confirmed via the installed SDK directly
(`client.branding.phone.templates`) - the two are genuinely separate REST paths, not two names for
the same thing (confirmed with the user 2026-12-16).

## A real collection, unlike `email-templates`

There's a real `list()` endpoint and a real server-assigned `id` - this entity doesn't need
`email-templates`' own fixed-name-synthesis or inverse update-then-create dance. `type` (one of the
fixed `otp_verify`/`otp_enroll`/`change_password`/`blocked_account`/`password_breach` enum values)
is a normal field on the record, not the identifier - `id` is. In practice Auth0 only allows one
template per `type` per tenant (a `create()` for a `type` that already exists 409s - confirmed via
`auth0-deploy-cli`'s own handler, which falls back to `update()` on exactly that), so `type` still
works well as this project's own `fileName`.

## Read-only metadata stripped on write

`id`/`channel`/`customizable`/`tenant` are server-assigned, read-only fields a pulled record
carries but neither `create()` nor `update()` accepts - confirmed by diffing
`GetPhoneTemplateResponseContent` against `CreatePhoneTemplateRequestContent`/
`UpdatePhoneTemplateRequestContent` directly. `type` is additionally stripped on update only -
immutable once a template is created (the update request type has no room for it at all).

## `content.syntax` is update-read-only; `content.from` rejects blank

`content.syntax` has no place in the SDK's own update request type (`PartialPhoneTemplateContent` -
just `from`/`body`) even though it's a normal, settable field on create - read-only once set.
`content.from` is optional on both create and update but the API rejects an empty string, which is
what a freshly-pulled, never-configured template's own record naturally has - dropped when blank on
both, rather than sent as `""`. Both of these are confirmed via `auth0-deploy-cli`'s own
`PhoneTemplatesHandler` (which independently special-cases each), not re-verified against a live
tenant this session - see `sanitize.ts`.

## `reset`/`test` aren't wired in

The SDK also exposes `client.branding.phone.templates.reset(id)` (resets a template back to Auth0's
own default content) and `.test(id, { to })` (sends a real test notification) - out of scope here,
same "deferred, not designed" reasoning as `branding-themes`' own un-wired `DELETE`. Revisit if
either is ever asked for.

## No pagination

`list()` takes no page/per_page params at all (just an optional `disabled` filter) - there are only
5 possible template types per tenant, so one call always returns everything; no `paginateAll`
needed here unlike most other `list()` methods in this directory.
