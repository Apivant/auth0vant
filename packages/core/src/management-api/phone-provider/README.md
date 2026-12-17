# Phone Provider

One file per Management API endpoint (`get-phone-provider.ts`, `list-phone-providers.ts`,
`create-phone-provider.ts`, `update-phone-provider.ts`, `delete-phone-provider.ts`), each a
near-literal mirror of its docs page: https://auth0.com/docs/api/management/v2/branding

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to the phone provider.

## A real collection, shaped like phone-templates - not a fixed path

Same shape as `../phone-templates/` - real `list()`/`create()`/`get(id)`/`update(id)`/
`delete(id)`, no fixed singleton path. Auth0 only allows one phone provider per tenant in practice
(confirmed via `auth0-deploy-cli`'s own `PhoneProviderHandler`, which warns if more), but that's
enforced server-side, not something this module assumes - see
`packages/tenant-config/src/phoneProviderEntity.ts` for how this project treats it as a singleton
anyway (one local file), including synthesizing the "nothing configured yet" 404 this API has no
dedicated endpoint of its own to provide (only `list()`, which just answers with an empty array).

## `name`/`credentials`/`configuration` depend on which provider

`name` is `"twilio"` or `"custom"` (`PhoneProviderNameEnum`). Each has its own `credentials`/
`configuration` shape (confirmed via the SDK's own `TwilioProviderCredentials`/
`TwilioProviderConfiguration`/`CustomProviderCredentials`/`CustomProviderConfiguration`):

- `twilio`: `credentials: { auth_token }`, `configuration: { sid, delivery_methods, default_from?,
mssid? }`.
- `custom` (Action-backed): `credentials: {}` - a genuinely empty, complete object, not something
  missing - and `configuration: { delivery_methods }`.

## `credentials` is fully write-only - more so than `email-provider`'s own

Confirmed via the SDK's own types: `GetBrandingPhoneProviderResponseContent`/
`CreateBrandingPhoneProviderResponseContent`/`UpdateBrandingPhoneProviderResponseContent` have no
`credentials` field at all - unlike `email-provider`, where a handful of non-secret identifying
sub-fields (`smtp_host`, ...) still come back. There's nothing to partially merge against; whatever
was sent is restored wholesale after a write, not field-by-field - see
`phoneProviderEntity.ts`'s own `updatePhoneProviderRecord`.

## `name` is mutable on update, unlike phone-templates' `type`

`UpdateBrandingPhoneProviderRequestContent` allows changing `name` (confirmed via the SDK's own
type) - unlike `phone-templates`' immutable `type`, so it isn't stripped here.

## `reset`/`test` aren't wired in

The SDK also exposes `client.branding.phone.providers.test(id, { to })` (sends a real test phone
notification) - out of scope here, same "deferred, not designed" reasoning as `phone-templates`'
own un-wired `reset`/`test`. Revisit if ever asked for.
