# Email Provider

One file per Management API endpoint (`get-email-provider.ts`, `create-email-provider.ts`,
`update-email-provider.ts`, `delete-email-provider.ts`), each a near-literal mirror of its docs
page: https://auth0.com/docs/api/management/v2/emails

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to the email provider.

## `get()` always requests every field

A bare `GET /emails/provider` only returns `name`/`enabled` by default - `credentials`/
`default_from_address`/`settings` need an explicit `fields`/`include_fields` query, confirmed by
the SDK's own `GetEmailProviderRequestParameters` doc comment ("Leave empty to retrieve `name` and
`enabled`. Additional fields available include `credentials`, `default_from_address`, and
`settings`."). `get-email-provider.ts` always requests every field, so nothing calling this module
needs to know to ask.

## `credentials` is write-only

Confirmed by diffing the SDK's own types: `GetEmailProviderResponseContent`/
`UpdateEmailProviderResponseContent`'s `credentials` field (`EmailProviderCredentials`) only ever
carries `api_user`/`region`/`smtp_host`/`smtp_port`/`smtp_user` - never the actual secret
(`api_key`/`accessKeyId`/`secretAccessKey`/`smtp_pass`/`clientSecret`/`connectionString`, depending
on provider). A plain create/update response handed straight back to a caller would silently drop
whatever secret (or `##NAME##` placeholder - see `keywordPlaceholders.ts`) was just sent, even
though it's genuinely still set on the tenant - `packages/tenant-config/src/emailProviderEntity.ts`
merges the credentials just sent back into the response before returning it, the same reasoning as
actions' own `secrets[].value` handling (`secretsMerge.ts`), just for a flat object instead of an
array.

## A real `DELETE` exists, unlike `email-templates`

Confirmed via the SDK's own `client.emails.provider.delete()` (despite `auth0-deploy-cli`'s own
comment claiming otherwise - not reliable here, the installed SDK's actual type signature is the
source of truth, not a comment in a different, deploy-cli-specific codebase).

## No field stripping beyond `credentials`' own write-only shape

Nothing else needs stripping - `name`/`enabled`/`default_from_address`/`settings` round-trip as-is.
