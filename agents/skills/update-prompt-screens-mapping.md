# Skill: checking the prompt→screen mapping and Auth0's default prompt text

## What this is

Auth0's hosted Universal Login web app (the actual React app served to end users during login) is
built from a package called `react-components`, published to a version-pinned CDN path:

```
https://cdn.auth0.com/ulp/react-components/<version>/languages/prompts.json
https://cdn.auth0.com/ulp/react-components/<version>/languages/en/prompts.json
```

Both are plain JSON, fetchable with no authentication. They're the **only** source found so far
for two things neither the OpenAPI schema nor `auth0-deploy-cli` expose:

- **`languages/prompts.json`** - which screens belong to which prompt, plus each prompt's
  `allowedInterpolationVariables`. Shape:
  ```json
  {
    "login": { "screens": ["login"], "allowedInterpolationVariables": ["companyName", "clientName", ...] },
    "reset-password": { "screens": ["reset-password-request", "reset-password-email", ...], "...": "..." }
  }
  ```
  This is what `packages/tenant-config/src/generate/entity-handlers/promptsText.ts`'s
  `SCREENS_BY_PROMPT` is hand-copied from (fetched at version `1.227.4`), used to filter the
  `generate > Custom Text` screen picker down to screens that actually belong to the selected
  prompt.
- **`languages/en/prompts.json`** - the actual default English copy, nested exactly like the real
  custom-text API's own response shape: `{ promptName: { screenName: { textKey: "english copy" } } }`.
  Confirmed (version `1.233.1`) but **not used anywhere in this codebase yet** - this is the data
  source that would unblock two previously-parked ideas: pre-filling `generate > Custom Text`'s
  blank placeholder with real default wording, and stripping Auth0's own default text out of a
  pulled record that's only been partially customized (see `agents/plans/013 Add prompts custom
  text.md`'s "Deliberately parked" section). Revisit only if explicitly asked to.

## Why this exists

Confirmed by direct testing: neither is exposed anywhere official.

- The OpenAPI schema types `prompt`/`screen` as two independent flat enums on the *rendering*
  endpoints' path parameters, with no cross-reference, `oneOf`, or discriminator tying specific
  screens to specific prompts - and the response schemas that actually pair them up
  (`GetAculResponseContent`, `ListAculsResponseContentItem`) type both fields as plain,
  unconstrained strings.
- `auth0-deploy-cli`'s own `customText` JSON-schema validator (`src/tools/auth0/handlers/
  prompts.ts`) doesn't model a mapping either - it applies the identical flat `screenTypes` list as
  valid properties under *every* `promptType`, no real per-prompt subset.
- There's no published default-text reference at all (`customize-text-elements` docs page is
  prose/tables, English-only, no structured export - see "013"'s own notes).

## Important caveat: this is not a stable, versioned API

The CDN path is version-pinned (`.../1.227.4/...`, `.../1.233.1/...` - two different fetches in
the same session already landed on two different versions) with **no `latest` alias** - confirmed,
`.../latest/languages/prompts.json` returns `403`. This is an internal build artifact of Auth0's
hosted login UI, not a published, versioned API with any stability contract:

- No way to programmatically check "is there a newer version" the way `npm run openapi:update`
  can re-fetch the OpenAPI schema's own stable, always-current URL.
- Auth0 could change the shape, move it, or drop it with zero notice.
- Re-syncing later means manually finding a current version string - e.g. open a live Universal
  Login page in a browser, check the network tab for a `react-components/<version>/...` request,
  or just try incrementing/decrementing from the last known version until one 200s.

Because of this, treat anything sourced from it as a **hand-maintained, best-effort snapshot**,
not something to wire an automated drift-check against (unlike `PROMPT_NAMES`/`SCREEN_NAMES`,
which read their drift-check straight out of a committed, OpenAPI-schema-backed reference file -
there's no equivalent committed source to diff this against).

## How to re-check `SCREENS_BY_PROMPT`

1. Find a current version (see caveat above).
2. `curl -s https://cdn.auth0.com/ulp/react-components/<version>/languages/prompts.json -o /tmp/ulp-prompts.json`
3. Diff its `<prompt>.screens` arrays against `SCREENS_BY_PROMPT` in
   `packages/tenant-config/src/generate/entity-handlers/promptsText.ts` - a small Python/Node
   script reading both and printing added/removed screens per prompt is enough; no test enforces
   this automatically (see caveat above).
4. Also diff its top-level keys against `PROMPT_NAMES`
   (`packages/tenant-config/src/promptsTextEntity.ts`) - as of the `1.227.4` fetch, the CDN file
   was missing `customized-consent` (a real prompt per the OpenAPI schema) and `SCREEN_NAMES` had
   one screen (`async-approval-wrong-user`) not present under any prompt in the CDN file either -
   both documented as known gaps in `SCREENS_BY_PROMPT`'s own comment; re-confirm they're still
   gaps (or close them) on any re-check.

## Maintenance

Nothing in this codebase automatically re-fetches or diffs either file - revisit this doc and
`SCREENS_BY_PROMPT` by hand if prompt/screen generation starts looking wrong, or periodically
alongside an `npm run openapi:update` pass (see `update-auth0-openapi-schema.md`).
