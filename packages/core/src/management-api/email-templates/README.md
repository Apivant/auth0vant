# Email Templates

One file per Management API endpoint (`get-email-template.ts`, `create-email-template.ts`,
`update-email-template.ts`), each a near-literal mirror of its docs page:
https://auth0.com/docs/api/management/v2/email-templates

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to email templates.

## Fixed set of names, no list endpoint

`templateName` is one of a fixed 14-value enum (`EmailTemplateNameEnum` - see
`tools/openapi/reference/emailTemplates.md`'s "Enums" section) - there's no "list email templates"
endpoint. `packages/tenant-config/src/emailTemplatesEntity.ts` synthesizes the full set and fetches
each one in parallel, the same way `promptPartialsEntity.ts` does for `/prompts/{prompt}/partials`.

## `update()` maps to `PUT` ("set"), not `PATCH` ("update")

The SDK itself exposes `create`/`get`/`set` (PUT, full replace)/`update` (PATCH, partial) - this
module only wires up `create`/`get`/`update`, with `update` calling the PUT endpoint. Every other
entity's own "update" already means "send the whole local record," matching
`universal-login-template`'s and `prompts-partials`' own PUT-based "update"/"set" - the PATCH
endpoint is unused here.

## No DELETE endpoint

A template that's never been configured just 404s on GET - "deleting" one is pushing blank content
instead, the same `deleteByBlanking` pattern `prompts-partials` uses (see
`entityRegistry.ts`'s own entry for `email-templates`).

## `template` doubles as both path param and a required body field

`SetEmailTemplateRequestContent`/`CreateEmailTemplateRequestContent` both require `template` in the
body, even though `update`'s is already in the URL path - `update-email-template.ts`'s request
builder fills it in from its own `templateName` argument, so nothing calling this module ever needs
to pass it twice.

## No field stripping

Confirmed by diffing `GetEmailTemplateResponseContent` against
`CreateEmailTemplateRequestContent`/`SetEmailTemplateRequestContent`: all three share the same
fields, nothing read-only in between. A pulled record round-trips as-is.
