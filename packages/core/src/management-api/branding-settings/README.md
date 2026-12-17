# Branding Settings

One file per Management API endpoint (`get-branding.ts`, `update-branding.ts`), each a
near-literal mirror of its docs page: https://auth0.com/docs/api/management/v2/branding

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows. This README only covers what's specific to branding settings.

## Not the same resource as `../branding-themes/`

`GET`/`PATCH /branding` covers four fields - `colors.primary`, `colors.page_background` (solid or
gradient), `favicon_url`, `logo_url`, `font.url` - and is the Classic Universal Login experience's
branding config. `branding-themes/` is a separate, much more granular resource (borders, 16 named
colors, per-element fonts, widget layout, ...) for the New Universal Login Experience. **The two
are independent API resources with no automatic sync between them** - updating one never changes
the other, and the theme has no equivalent of `favicon_url` or a gradient page background at all.
See `packages/tenant-config/src/brandingEntity.ts` for how this project groups both under one
`"branding"` entity anyway, as two sibling local files rather than shared data.

## No field stripping

Unlike most entities, nothing needs stripping on either side - confirmed by diffing
`GetBrandingResponseContent` against `UpdateBrandingRequestContent` directly: both have exactly the
same four fields, nothing read-only in between. A pulled record round-trips as-is.

## Endpoints

- `get-branding.ts` - `GET /branding`
- `update-branding.ts` - `PATCH /branding`
