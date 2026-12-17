# Custom Domains

One file per Management API endpoint, named after the operation (`get-custom-domain.ts`,
`list-custom-domains.ts`, `create-custom-domain.ts`, ...), each a near-literal mirror of its docs
page: https://auth0.com/docs/api/management/v2/custom-domains

See `../clients/README.md` for the full conventions every entity directory in `management-api/`
follows (request builders return a `RequestDescriptor`, never call `fetch` directly, reuse the
`auth0` SDK's own `Management` types, etc.). This README only covers what's specific to custom
domains.

## Scope

- `list`/`get`/`create`/`update`/`delete` - the standard collection operations, identified by
  `custom_domain_id`.
- `setDefault` (`PATCH /custom-domains/default`) - exposed so `entityRegistry.ts`'s
  `publishAfterWrite` hook can call it whenever a pushed record's own `is_default` is `true`, same
  shape as auth0-deploy-cli's own post-write step for this entity.
- `test`/`verify` (DNS-verification lifecycle actions) and `getDefault` are **not built** -
  auth0-deploy-cli's own handler never calls either, and neither maps onto a plain CRUD write. See
  `agents/plans/011 Add branding theme, text, and custom domains.md` for the reasoning.

## No `exportFields.ts`

Unlike `clients`/`actions`, nothing in `CustomDomain`'s GET/LIST response is a live secret or a
field the API would reject echoed straight back - every field is either real config or read-only
reference data (`status`, `verification`, `certificate`, `primary`, `is_default`,
`origin_domain_name`), kept in local config the same way `clients` keeps `created_at`/`updated_at`
for reference despite stripping them independently on write. `create-custom-domain.ts`/
`update-custom-domain.ts` each strip what their own request type doesn't accept - confirmed by
diffing `CustomDomain` against `CreateCustomDomainRequestContent`/`UpdateCustomDomainRequestContent`
directly in the installed `auth0` SDK, not carried over from auth0-deploy-cli's own strip lists
(which name a couple of fields, e.g. `created_at`/`updated_at`, the current API doesn't even return
on this resource).

## Endpoints

- `get-custom-domain.ts` - `GET /custom-domains/:id`
- `list-custom-domains.ts` - `GET /custom-domains` (plain array, no pagination envelope)
- `create-custom-domain.ts` - `POST /custom-domains`
- `update-custom-domain.ts` - `PATCH /custom-domains/:id`
- `delete-custom-domain.ts` - `DELETE /custom-domains/:id`
- `set-default-custom-domain.ts` - `PATCH /custom-domains/default`
