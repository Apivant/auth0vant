I want to add the following, in this order:

- [Flow Vault Connectors](tools/openapi/reference/flows.md)
- [Flows](tools/openapi/reference/flows.md)
- [Forms](tools/openapi/reference/forms.md)

The order here is important because Flows rely on Vaults existing and Forms rely on the Flows existing.

Potentially relevant deployment logic may be in the Deploy CLI files:

- `/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/*`

Please ask if there are any non-standard deployment patterns in the deploy CLI before moving forward.

Make sure to address all commands provide by this package (but ask if there are parts that seem unclear or don't apply):

- `validate` - There are no checks currently but it should be wired up
- `generate` - we need to handle generating all three but don't need a blank version. Since
  flows/forms reference each other by identifier (not name - see below), `generate` should prompt
  the user to pick from existing local files at each step, in dependency order: a vault connection
  generate prompts for the local client it needs, a flow generate prompts for a local vault
  connection, a form generate prompts for a local flow. This part is expected to get complicated
  - bookmark it and address it last, after the rest of each entity works.
- `delete` - because of the inter-connectivity, flows can't be deleted if there are forms using
  them, and vault connections can't be deleted if there are flows using them
- `clone` is out of scope for this plan - references stay as the raw identifiers the API returns
  (no name-based resolution or clone-time markers). Clone support for these entities will be
  handled later, together with the generic cross-entity reference work in plan 015.

---

**Agent notes:**

Audience: an agent resuming this work with no prior conversation history. This isn't
documentation of what exists (read the code for that) - it's the state as of the first
implementation pass (2026-12-16), the decisions made and why, and what's still open. Re-read the
actual files before acting on anything below.

## Order confirmed, decisions corrected before any code was written

- The build order from the original ask (Vault Connectors → Flows → Forms) is exactly right -
  confirmed against `auth0-deploy-cli`'s own handlers, which carry explicit `@order()` push
  priorities: `flowVaultConnections` = 70, `flows` = 80, `forms` = 90.
- The original ask's `delete` direction was backwards and got corrected during planning, before
  any code: it's not "forms can't be deleted if there are flows attached" - it's the reverse.
  `auth0-deploy-cli`'s own handlers show the reference direction is Forms → Flows → Vault
  Connections (each depends on the one before it existing), so the real constraint is "can't
  delete a Flow while a Form references it" and "can't delete a Vault Connection while a Flow
  references it." The plan text above was updated to reflect this before building anything.
- `clone` really did stay out of scope the whole way through, as planned - nothing in this pass
  touches it. References (`connection_id`, `flow_id`) are kept as the raw ids the API returns, no
  name-based resolution, matching the same choice already made for `grants`' own
  `client_id`/`audience`. The cross-tenant reference problem this creates for `clone` is still
  parked for plan 015.

## Built, in order

1. **`flow-vault-connections`** - `management-api/flow-vault-connections/` (standard
   get/list/create/update/delete, mirroring `resource-servers`), `entityRegistry.ts` entry,
   `validate` wired up with no checks yet, and a `generate > Vault Connection` type - blank only,
   no template concept (none exist in `auth0-templates` for this type). Only `app_id: "AUTH0"`
   gets real `setup`: it ties the connection to one of the tenant's own local clients, an API
   audience (defaulting to this tenant's own Management API), and the client's secret as a
   `##NAME##` placeholder. Every other `app_id` is written with no `setup` at all - a valid
   "uninitialized" create variant for all 20, finished later through Auth0's own dashboard.
   `setup` itself is fully write-only (confirmed against the SDK's own types - no response ever
   echoes it back), so `flowVaultConnectionsEntity.ts` restores a local record's `setup` onto
   whatever create/update returns before it's written to disk.
2. **`flows`** - `management-api/flows/` (same CRUD shape), `entityRegistry.ts` entry, `validate`
   wired up, and `generate > Flow` - template-only, no blank path (a flow's actions are too
   template-specific to scaffold generically, confirmed with the user). A flow's `actions[]` can
   carry a `connection_id` at arbitrary nesting depth; `generate`'s own `resolveConnectionPlaceholder`
   resolves it by prompting once for which local vault connection the flow should use, then
   substituting that id everywhere `connection_id` was found - built on two new small generic
   utilities, `findNestedKeyValues`/`replaceNestedKeyValues` (`packages/tenant-config/src/
findNestedKeyValues.ts`). The delete constraint from the corrected plan above is enforced by
   `deleteEntity.ts`'s own `assertNoFlowReferencesConnection`, the same recursive scan used in
   reverse.
3. **`forms`** - `management-api/forms/` (same CRUD shape), `entityRegistry.ts` entry, `validate`
   wired up, and `generate > Form` - template-only too. Its own `flow_id` resolution
   (`resolveFlowPlaceholders`) is _not_ a copy-paste of the Flow version: checking the real
   templates in `auth0-templates` showed a single form commonly references _several different_
   flows at once (e.g. "Form > Change Email with Verification" references four, by node), so
   Forms prompts once per **distinct** existing `flow_id` value rather than collapsing every
   occurrence into one answer the way Flow's single-connector `connection_id` does. The mirror
   delete constraint, `assertNoFormReferencesFlow`, blocks deleting a flow a local form still
   references.

## The `connection_id`/`flow_id` placeholder convention changed twice, after the first pass

This wasn't right on the first attempt - revised twice based on user feedback, after templates had
already been built against the first version:

1. **First version**: a flow template's `connection_id` held the vault connection's own _name_ as
   a plain string (`"Auth0 Forms Connector"`), matched at generate time against a local
   connection's `name`. This surfaced a real problem immediately: two near-duplicate templates in
   `auth0-templates` had already drifted onto two different name strings
   (`"Auth0 Forms Connector"` vs. `"Forms Connector"`) for what should've been the same connector.
2. **Second version**: switched the placeholder to `null` instead of a name - the value never
   mattered for matching (every real template needs at most one connector), so a name only
   invited drift. Updated the three real templates that had one (`auth0-templates`'
   `Flow > Verify OTP & Update User Email`, `Flow > Verify OTP & Update User Email Verified`,
   `Solution > MFA Management/Flow > Delete MFA`) to use `null`.
3. **Third version (current)**: broadened again after the user pointed out a template is often
   just a flow/form exported straight from another tenant, which would have _that_ tenant's own
   real connection/flow id already in place, not `null` - and editing it by hand before use
   defeats the point. `resolveConnectionPlaceholder`/`resolveFlowPlaceholders` now treat **any**
   existing value as needing resolution, not just `null` - `null`, a name, or a real foreign-tenant
   id are all replaced identically. `null` is still a fine convention for a template someone
   writes by hand (self-documenting "fill this in"), but nothing requires it anymore.

## Real bug caught and fixed after Forms was built: `list()` silently stripped all content

Built initially the same way as `flow-vault-connections` - `list()` returned the live endpoint's
own thin summary shape (`FormSummary`/`FlowSummary`) directly, reasoning (by analogy from
`flow-vault-connections`' own `environment` gap) that a per-record `get()` expansion "wasn't worth
it." This was wrong for these two entities specifically: `GET /forms`/`GET /flows` are missing not
some minor field but the entity's _entire actual content_ -
`messages`/`languages`/`translations`/`nodes`/`start`/`ending`/`style` for forms, `actions` for
flows. A bulk `pull` was silently writing near-empty records to every local file. Caught when the
user noticed pulled Form data was incomplete.

Checked `auth0-deploy-cli`'s own real source to confirm the right fix rather than guessing:
`FormsHandler.getForms`/`FlowsHandler.getFlows` both always expand `list()` into a per-id `get()`
call before dumping. `flowVaultConnections.ts`'s own `getAllFlowConnections`, by contrast, does
**not** expand - confirmed in the same pass - so `flow-vault-connections`' own thinner `list()`
(missing `environment`) was left unchanged; it already matches deploy-cli's own behavior, not a
bug. Fixed `forms`/`flows`' own `list()` in `management-api/<entity>/index.ts` to page through the
summary endpoint as before, then call `get()` for each id and return the full record - same
list-then-get shape as deploy-cli. If a tenant was pulled before this fix, its local
`forms`/`flows` files are the broken thin version and need a fresh `pull --entity forms --entity
flows` (or `--all`) to get the real content.

## Open for later

- `clone` and the generic cross-entity reference mechanism - still fully deferred to plan 015, as
  originally scoped. Nothing here builds toward it yet.
- No conventions doc exists in the `auth0-templates` repo itself explaining the
  `connection_id`/`flow_id` placeholder convention (any value works, gets resolved at generate
  time) for whoever writes the next template there - flagged to the user, not yet acted on.
- `flow-vault-connections`' own `list()` still doesn't expand to the fuller shape (missing
  `environment` on a bulk pull) - deliberately left matching `auth0-deploy-cli`'s own behavior, not
  revisited as part of the forms/flows fix above.
