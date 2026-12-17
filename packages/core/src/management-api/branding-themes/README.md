# Branding Themes

One file per Management API endpoint, named after the operation (`get-default-theme.ts`,
`create-theme.ts`, `update-theme.ts`), each a near-literal mirror of its docs page:
https://auth0.com/docs/api/management/v2/branding

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to branding themes.

## A singleton with separate create/update endpoints

At most one theme exists per tenant, discoverable only via `GET /branding/themes/default` - there's
no `list()`. Despite that, `create`/`update` are genuinely separate endpoints (confirmed against
`auth0-deploy-cli`'s own `ThemesHandler`, which treats this the same way: "Themes are singletons -
at most one per tenant"). Every other singleton built so far (`settings`, `branding-ulp`) only ever
calls `update()` - this is the first one needing a get-or-create decision at write time.

This module only exposes the three raw primitives (`get`, `create`, `update(themeId, body)`) -
mirroring the real endpoints 1:1, same as every other entity module. The get-or-create branching
itself lives in `packages/tenant-config/src/brandingThemeEntity.ts`, not here - deciding which
endpoint to call based on whether a theme already exists is tenant-config's job (see this project's
own boundary: entity-specific sequencing belongs in `packages/tenant-config`, not
`management-api/`). From there it's one of two sub-resources `packages/tenant-config/src/
brandingEntity.ts` groups under one local `"branding"` entity, alongside the separate, much
simpler `../branding-settings/` module (`GET`/`PATCH /branding`) - the two are independent API
resources with no automatic sync between them, just sibling local files
(`tenants/<tenant>/branding/settings.json` + `tenants/<tenant>/branding/theme.json`).

## `get()`'s 400-to-404 normalization

`GET /branding/themes/default` can fail two different ways, both meaning "nothing to pull right
now," confirmed against `auth0-deploy-cli`'s own `getThemes()`:

- **404** - no theme has ever been created on this tenant yet.
- **400** - Universal Login customization isn't enabled on this tenant at all (a different,
  unrelated reason).

Rather than teaching every caller a second status to check for, `get()` normalizes a 400 into a 404
before it ever leaves this module - `brandingEntity.ts`'s own 404-skip (the same
"sub-resource isn't configured, skip it" pattern `mfaEntity.ts` already established for Guardian/
MFA) then treats both cases identically with no extra status check needed there.

## No `delete()`

Branding themes do have a real `DELETE /branding/themes/:themeId` endpoint, but the `"branding"`
entity has no `create()`/`delete()` for either of its sub-resources (see `brandingEntity.ts`) - same
shape as `mfa`, already handled generically by `canDeleteEntity`/`cloneSingleFile`'s `!entity.create`
check (see project 009's "Gap found and fixed" notes). Wiring in a real delete for just the theme
sub-resource would mean new, sub-resource-specific delete handling, out of scope here.

## Endpoints

- `get-default-theme.ts` - `GET /branding/themes/default`
- `create-theme.ts` - `POST /branding/themes`
- `update-theme.ts` - `PATCH /branding/themes/:themeId`
