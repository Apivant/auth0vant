---
paths:
  - "packages/core/src/management-api/**"
  - "packages/tenant-config/src/entityRegistry.ts"
  - "packages/tenant-config/src/*Entity*.ts"
  - "packages/tenant-config/src/generate/entity-handlers/**"
---

- Before building or modifying an API entity, run `npm run openapi:update` and read the relevant
  `tools/openapi/reference/<group>.md` for the exact path/method/scope - see
  `agents/skills/update-auth0-openapi-schema.md` and `packages/core/src/management-api/AGENTS.md`.
- If the entity (or a `generate` entity-handler offering a picker for one of its fields) hardcodes
  a fixed value list mirroring an Auth0 enum (e.g. a prompt/screen/factor name), cross-check it
  against that same file's "Enums" section, and update both the list and its test if Auth0 has
  added or removed a value since - see `promptsTextEntity.ts`'s `PROMPT_NAMES` and
  `generate/entity-handlers/promptsText.ts`'s `SCREEN_NAMES`, and each one's own test, for the
  pattern (a test reading the committed reference file directly, never the gitignored `.cache/`).
