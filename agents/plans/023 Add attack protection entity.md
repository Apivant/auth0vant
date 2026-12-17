**Original context**

Requested 2026-12-17. API reference: `tools/openapi/reference/attackProtection.md` (12 operations,
6 GET/PATCH sub-resource pairs). Prior plans flagged as potentially relevant:
`009 Add universal login template and partials.md`, `008 Add tenant settings entity.md`,
`006 Add all API entities.md`, `011 Add branding theme, text, and custom domains.md`,
`012 Add APIs (resource servers) and grants.md`. Deploy CLI reference:
`/Users/joshcanhelp/Code/auth0-deploy-cli/src/context/directory/handlers/attackProtection.ts`.

Audience: an agent resuming this with no prior conversation history. This is a review pass, before
any code is written - re-read the actual code/SDK types before trusting anything below.

## The 6 sub-resources

| id (proposed) | GET/PATCH scope | Shape |
|---|---|---|
| `bot-detection` | `attackProtection.botDetection` | flat, symmetric GET/PATCH |
| `breached-password-detection` | `attackProtection.breachedPasswordDetection` | flat, symmetric |
| `brute-force-protection` | `attackProtection.bruteForceProtection` | flat, symmetric |
| `captcha` | `attackProtection.captcha` | **asymmetric - see below** |
| `phone-provider-protection` | `attackProtection.phoneProviderProtection` | trivial: `{ type: enum }` |
| `suspicious-ip-throttling` | `attackProtection.suspiciousIpThrottling` | flat, symmetric |

Confirmed directly against the SDK's own types (`node_modules/auth0/dist/cjs/management/api/types/
types.d.ts` and `.../requests/requests.d.ts`), not deploy-cli's own transformed export shape - 5 of
6 have no read-only/write-only field mismatch at all (GET and PATCH request bodies carry the same
fields). **`captcha` is the exception**: `GetAttackProtectionCaptchaResponseContent` returns each
configured provider's public fields only (e.g. `hcaptcha.siteKey`) and never a secret,
while `UpdateAttackProtectionCaptchaRequestContent` requires the provider's secret
(`hcaptcha.secret`, `friendly_captcha.secret`, etc.) to configure or change it - the exact same
"write-only field" shape `email-provider` already solved (see
`packages/core/src/management-api/email-provider/README.md`'s "`credentials` is write-only" section
and `packages/tenant-config/src/emailProviderEntity.ts`'s merge-back-what-was-just-sent handling).

## Existing, pre-built pieces this plan does NOT start from scratch

- **`validate` already has a real, working `"attack-protection"` entity** -
  `packages/tenant-config/src/validate/entity-handlers/attackProtection/` (15 checks, all backed by
  `@auth0/auth0-checkmate`'s analyzer) and `runValidate.ts`'s `SUPPORTED_ENTITIES`/`getEntityFiles`/
  `loadAndValidate` branch, reading three flat files directly off disk:
  `breached-password-detection.json`, `brute-force-protection.json`,
  `suspicious-ip-throttling.json`, inside an `attack-protection/` directory. This was clearly built
  ahead of a real pull/push entity existing (no `entityRegistry.ts` entry, no `management-api`
  module today) - **the entity name and file-naming convention below are chosen to match what
  `validate` already expects**, not invented fresh, so wiring in `pull`/`push` doesn't create two
  different naming schemes for the same data.
- **`checkBotDetectionSetting` exists in `@auth0/auth0-checkmate` but is explicitly skipped today** -
  `attackProtection/index.ts`'s own comment says its field names don't match deploy-cli's export
  format. Checked the check itself (`node_modules/@auth0/auth0-checkmate/analyzer/lib/
  attack_protection/checkBotDetectionSetting.js`): it reads `challenge_password_policy`,
  `challenge_passwordless_policy`, `challenge_password_reset_policy`, `allowlist` - which are
  exactly `GetBotDetectionSettingsResponseContent`'s own field names, unchanged. The mismatch is
  deploy-cli-specific, not fundamental - **this check should now be wireable**, since this project
  stores the raw API response rather than deploy-cli's own transformed shape.
- **No checkmate analyzer exists for `captcha` or `phone-provider-protection` at all** (confirmed:
  only `checkBotDetectionSetting`/`checkBreachedPassword`/`checkBruteForce`/
  `checkSuspiciousIPThrottling` exist in the installed package). Same "registered entity, no
  dedicated checks yet" gap this project already has for `grants`/`branding`/`mfa` - not a
  regression, nothing to build here for this pass.
- **The "mfa" entity is the direct structural precedent**, not `settings`. Attack protection is six
  independent GET/PATCH singleton sub-resources with no id of their own, bundled under one local
  directory - exactly `mfaEntity.ts`'s own description of Guardian/MFA. Each gets a synthetic `id`
  (`list`/`get`/`update` only, no `create`/`delete`, `identifierField: "id"`), same
  `entityRegistry.ts` shape as the `"mfa"` entry. This sidesteps re-deriving pull/push/clone/watch
  mechanics - they already work correctly for this exact shape.

## Deploy-cli logic checked, not ported without being asked

- `attackProtectionDefaults`/`sortAttackProtectionArrays` (deploy-cli's `context/directory/
  defaults.ts`) - merges in defaults and sorts allowlist/shields arrays before writing local files,
  for stable diffs across exports. Not ported by default (same call as project 008's tenant-settings
  flags allowlist - deploy-cli-specific plumbing, not evidently needed here); flagged in case a real
  pull against `apivant-demo-00` shows noisy array ordering.
- deploy-cli's directory handler only ever reads/writes `bot-detection`/`captcha` **conditionally**
  (`isFile()` - i.e. only if a prior export already created them) and always reads the other three
  unconditionally. That's deploy-cli's own legacy-export quirk (older API versions didn't have
  bot-detection/captcha); every sub-resource here always exists and is always fetched the same way,
  matching `mfa`'s own "fetch what's configured, skip 404/403 as unconfigured" handling - no
  conditional-file-existence logic needed.
- deploy-cli's handler has no mention of `phone-provider-protection` at all (newer API surface than
  that handler covers) - no legacy behavior to check against for it; it's the simplest of the six
  (`{ type: "constant" | "exponential" }` or similar backoff enum - confirm exact enum values
  against `PhoneProviderProtectionBackoffStrategyEnum` while building).

## Open questions - please confirm before code is written

1. **Entity name**: use `"attack-protection"` (matches `validate`'s existing name/directory
   exactly), displayName "Attack Protection"?
2. **Sub-resource ids / filenames**: keep them identical to the files `validate` already expects -
   `bot-detection`, `breached-password-detection`, `brute-force-protection`, `captcha`,
   `phone-provider-protection`, `suspicious-ip-throttling` - so `pull`/`push` and `validate` point at
   the same files with no translation layer?
3. **Captcha secrets**: port `email-provider`'s "merge the secret that was just sent back into the
   response" pattern (so a pulled `captcha.json` never contains a live secret, and a push round-
   trips correctly), applied per-provider inside the sub-object that was actually configured?
4. **Validate expansion**: wire in `checkBotDetectionSetting` now that the field-name mismatch no
   longer applies, and leave `captcha`/`phone-provider-protection` with no dedicated checks (same
   norm as `grants`/`branding`/`mfa`)?
5. **`generate`**: skip entirely, same reasoning as tenant settings in project 008 (there's only
   ever one of each sub-resource, already live on any real tenant - nothing to scaffold from a
   template)?
6. **Array/default normalization**: skip porting `attackProtectionDefaults`/
   `sortAttackProtectionArrays` for this pass, revisit only if a real pull shows unstable diffs?

## Decisions confirmed with the user (2026-12-17) and what was built

1. **Entity shape: composite `"attack-protection"` entity**, same synthetic-id pattern as `"mfa"`.
2. **Captcha secrets: merge-back pattern**, same as `email-provider`'s write-only `credentials`.
3. **Validate: wire in `checkBotDetectionSetting` now** - field names do match the raw API
   response (confirmed, not just assumed - see the check's own source).
4. **`generate`: skipped entirely** - confirmed with a follow-up question; every sub-resource
   already exists live on any real tenant, nothing to scaffold from a template (not even captcha -
   it's reconfigured in place, not created fresh).

Built:

- **`packages/core/src/management-api/attack-protection-{bot-detection,
  breached-password-detection, brute-force-protection, captcha, phone-provider-protection,
  suspicious-ip-throttling}/`** - six new modules, one per sub-resource, same minimal
  get/update-only shape as every `mfa-*` module (no field stripping needed - confirmed field-by-
  field against the SDK's GET response vs. PATCH request types for all six; no tests, matching the
  established no-tests-for-pure-passthrough convention `mfa-*` already set). Wired into the
  composition root (`management-api/index.ts`).
- **`packages/tenant-config/src/attackProtectionEntity.ts`** (+ test) - the `mfaEntity.ts`-style
  composite dispatch, synthetic ids matching `validate`'s pre-existing file names exactly
  (`bot-detection`, `breached-password-detection`, `brute-force-protection`, `captcha`,
  `phone-provider-protection`, `suspicious-ip-throttling`). A 404/403 on any one sub-resource is
  skipped during a bulk pull/list rather than failing it (same reasoning as `mfa` - useful here
  since `phone-provider-protection` is the newest of the six and the most likely to be
  plan-gated). `mergeCaptchaSecrets` restores whatever provider secret was just pushed into the
  response before it's written to disk, keyed generically off whichever provider object was
  actually present in the push (`arkose`/`auth_challenge`/`hcaptcha`/`friendly_captcha`/
  `recaptcha_enterprise`/`recaptcha_v2`/`simple_captcha`), not hardcoded per-provider.
- **`entityRegistry.ts`** gained an `"attack-protection"` entry (displayName "Attack Protection"),
  list/get/update only, no create/delete - same as `mfa`, so `delete --entity`/`--all` exclude it
  (nothing to orphan-scan against) and `--file` only ever removes the local file.
  **`requiredManagementScopes.ts`** gained a matching scope family (`read:attack_protection`/
  `update:attack_protection`, both sub-resources share the one pair) - caught by its own existing
  drift test before this was remembered as a separate step.
- **Validate expansion**: four new check files
  (`attackProtectionBotDetection{PasswordPolicyDisabled,PasswordlessPolicyDisabled,
  PasswordResetPolicyDisabled,AllowlistPresent}.ts`), wired into `attackProtection/index.ts`'s
  `DEFINITIONS`/`validateAttackProtection`, replacing the old "skipped - field name mismatch"
  comment. `shared.ts`'s `AttackProtectionConfig` gained `botDetection`, and
  `runValidate.ts`'s `fileKeyMap` gained `"bot-detection.json"`. `captcha`/
  `phone-provider-protection` still have no dedicated checks (no checkmate analyzer exists for
  either) - same "registered entity, no checks yet" gap as `grants`/`branding`/`mfa`, not a
  regression.
- **Docs**: `packages/tenant-config/README.md` (new `attack-protection` paragraph in the `pull`
  section, `delete` section's exclusion list), `docs/commands/pull.md` (entity table + MFA/Attack
  Protection skip-on-404 note), `docs/commands/delete.md` (exclusion list). `docs/commands/
  validate.md` already listed `attack-protection` - no change needed there.
- **Build/test/lint/format all pass** (1550 tests, 203 files). A repo-wide `npm run format` run
  picked up unrelated pre-existing drift in `tools/openapi/reference/*`/`commands/init.ts` -
  reverted, out of scope for this change.

## Follow-up session (2026-12-17, same day): pull/push confirmed, three remaining items closed

User confirmed `pull`/`push` both work as expected against a real tenant (`petsmart-demo`, in the
`aid-demo-petsmart` project, which links this package via `file:../auth0-config-demo-modules` -
so this session's code was live there with no reinstall needed).

1. **`clone`**: exercised for real - `demo clone --from petsmart-demo --entity attack-protection
   --to <scratch>` cloned all 6 files; diffed byte-identical against the source (no identifier
   stripping applied, correctly, since `cloneSingleFile` only strips `identifierField` when
   `entity.create` exists - `attack-protection` has none, same as `mfa`). Scratch directory removed
   after confirming. No code change needed.
2. **Array/default normalization**: resolved empirically rather than by asking - pulled
   `attack-protection` twice in a row against `petsmart-demo` and diffed; both pulls produced
   byte-identical files. No instability observed, so `attackProtectionDefaults`/
   `sortAttackProtectionArrays` stays unported, as originally planned.
3. **`captcha`/`phone-provider-protection` validate coverage**: confirmed scope with the user before
   writing anything, since these would be new, hand-authored security judgments rather than ports
   of `@auth0/auth0-checkmate`'s already-vetted logic (this project's first check not backed by
   that library):
   - **Captcha**: skipped entirely per the user's choice - not confident enough in a specific rule
     to encode without a vetted source backing it.
   - **Phone provider protection**: built one check,
     `attackProtectionPhoneProviderProtectionDefaultBackoff.ts` - flags `type !== "exponential"`
     as a `"recommended"`-level finding (Auth0 recommends exponential backoff over the default
     strategy to better mitigate SMS/voice toll fraud). `shared.ts`'s `AttackProtectionConfig`
     gained a typed `phoneProviderProtection?: { type?: string }` field (replacing the gap).
     `runValidate.ts`'s `fileKeyMap` gained `"phone-provider-protection.json"`. Given a test -
     unlike its checkmate-wrapper siblings, this one has real hand-written branching logic, not a
     passthrough. Confirmed live against `petsmart-demo`: fires correctly
     (`type: "default"` on that tenant).

Build/test/lint/format all pass (1553 tests, 204 files).

## Status: built and verified end to end against a real tenant (`petsmart-demo`) - pull, push,
clone, and validate all confirmed working for this entity. `generate`/`delete` remain intentionally
out of scope (confirmed decisions above). Only remaining known gap: no validate coverage for
`captcha` (deliberately skipped, no vetted rule to encode).
