## Initial prompt

User originally asked about splitting `packages/tenant-config/src/commands/` out into its own
package, for clearer organization/docs. A fork investigated what that would actually require
(find its full report in this session's history if needed) - the short version: the 10 command
files have no cross-imports between them, but collectively reach into ~27 distinct internal
tenant-config files (`entityRegistry.ts`, `bootstrapTenant.ts`, `pushEntity.ts`, etc.), none of
them re-exported through any public `index.ts` today. A split would either formalize "reach into
the other package's `src/` directly" (the monorepo's existing cross-package convention, confirmed
via `report.ts` already doing exactly this to reach into `packages/app`) for that whole surface,
or require writing and maintaining a real public API for all of it - real, ongoing work beyond
just moving files.

The user's actual decision, after hearing that: the opposite direction entirely. **Merge
`packages/init` into `packages/tenant-config`** instead of splitting commands out - "those should
go together... let's keep it all in one place."

---

## Agent notes

Audience: an agent resuming this work with no prior conversation history. This isn't
documentation of what exists (read the code for that) - it's the state as of this pass
(2026-12-14), the decisions made and why. Re-read the actual files before acting on anything
below.

### What moved and why

`packages/init` was a separate workspace package with exactly one command (`init`) and its own
small set of scaffolding helpers (`buildProjectEslintConfig.ts`, `buildProjectPackageJson.ts`,
`checkDomainIsReachable.ts`, `defaultLocalAppPort.ts`, `ensureDirectory.ts`,
`ensureGitignorePatterns.ts`, `getRepoRoot.ts`, `writeFileIfMissing.ts`) - already depended on
`tenant-config` (`writeTenantConfigValue`/`resolveTenantDomain`/`resolveTenantType`, reached via
full `auth0-config-demo-modules/packages/tenant-config/src/...` paths, the monorepo's existing
cross-package convention), and `tenant-config`'s own `clone.ts`/`scriptEslint.ts` already
referenced `init` right back in their own doc comments (the two were already circling each other).
`init`'s own `package.json` dependencies (`chalk`, `commander`, `auth0-config-demo-modules`) were
already a strict subset of `tenant-config`'s - no dependency changes needed on that side at all.

**Structure chosen**: `commands/init.ts` joined the other 10 command files directly in
`packages/tenant-config/src/commands/`; every other init-only file moved into a new
`packages/tenant-config/src/init/` subdirectory - matching the exact precedent `generate/`,
`validate/`, and `report/` already set (a command file in `commands/`, its own supporting code
grouped in a same-named subdirectory next to it). No judgment call needed here - the codebase
already answers "where does a command's own helper code live" consistently three times over.

### Mechanical changes

- `git mv` for every file (preserves history) - `packages/init/src/*.ts(.test.ts)` →
  `packages/tenant-config/src/init/`, `packages/init/src/commands/init.ts` →
  `packages/tenant-config/src/commands/init.ts`.
- Import fixes, now that these are same-package: `commands/init.ts`'s three
  `auth0-config-demo-modules/packages/tenant-config/src/...` imports (`tenantConfigFile.js`,
  `resolveTenantDomain.js`, `resolveTenantType.js`) became relative (`../...`); its own 8 imports
  of init's helpers (`../buildProjectEslintConfig.js` etc.) gained an `init/` segment
  (`../init/buildProjectEslintConfig.js`); `init/buildProjectEslintConfig.ts`'s own import of
  `scriptEslint.js` became `../validate/utils/scriptEslint.js`. Every other moved file
  (`buildProjectPackageJson.ts`, `checkDomainIsReachable.ts`, `defaultLocalAppPort.ts`,
  `ensureDirectory.ts`, `ensureGitignorePatterns.ts`, `writeFileIfMissing.ts`, and all their tests)
  had zero cross-file imports to begin with - moved with no changes at all.
- **`getRepoRoot.ts`'s path-climbing math needed updating, and didn't have a test guarding it.**
  It resolves the monorepo root by counting `".."` segments from its own file location
  (deliberately not `process.cwd()`, so `init` resolves the same regardless of invocation
  directory) - `packages/init/src/` was 3 levels down, the new `packages/tenant-config/src/init/`
  is 4 (one more, from the added `init/` subdirectory), so the old `join(here, "..", "..", "..")`
  needed a fourth `".."` or it would've silently resolved one directory too high. **No test existed
  for this before** - added `getRepoRoot.test.ts` (asserts the resolved path's own `package.json`
  really is `auth0-config-demo-modules`'s, and that `bin/demo.ts` exists under it), verified
  correct both via the new test and a direct `tsx -e` runtime check before considering this done.
- `tenant-config/src/index.ts` gained `export { registerInitCommand } from "./commands/init.js";`
  (prepended, matching `bin/demo.ts`'s own call order - `init` always runs first).
- `bin/demo.ts`: dropped its separate `packages/init/src/index.js` import, `registerInitCommand`
  joined the existing destructured import from `packages/tenant-config/src/index.js`.
- `packages/init/` deleted entirely (`git rm -r`) - `package.json`, `tsconfig.json`, `README.md`,
  the one remaining `src/index.ts`.
- Doc-comment path references fixed: `commands/clone.ts`'s own comment (pointed at
  `packages/init/src/commands/init.ts`, now just `commands/init.ts`),
  `validate/utils/scriptEslint.ts`'s own comment (now `init/buildProjectEslintConfig.ts`).
- `packages/tenant-config/README.md` gained a new `## init` section (first, before `## validate`,
  matching it being the logical first command to run) - migrated from `packages/init/README.md`'s
  own content before that file was deleted, trimmed to this README's own denser style.
  `packages/README.md`'s `demo init` entry's package attribution corrected
  (`_auth0-demo-init._` → `_auth0-demo-tenant-config._`) - its broader staleness (claims
  `init` only "partially implemented," M2M credential collection "not implemented yet" - both
  long since built) was **not** touched, pre-existing and unrelated to this move.
- **Not touched, by design**: `agents/plans/003 Restructure.md`/`010 ...md`, which reference
  `packages/init` in their own historical text - these are point-in-time snapshots, not living
  docs, per this project's own established convention (see e.g. project 019's own notes on the
  same point).

### Verification

`npx tsc --noEmit -p packages/tenant-config` and `-p .` (whole repo, catches `bin/demo.ts`) both
clean. Full suite: `npx vitest run` - 1318 tests (1316 before this move, +2 new `getRepoRoot`
tests), all passing. `npx eslint .` clean. Ran the real CLI end to end:
`npx tsx bin/demo.ts --help` lists `init` correctly as the first command (confirming the wiring
actually works, not just typechecks), and a direct `tsx -e` import of the moved `getRepoRoot.ts`
resolved `REPO_ROOT` to the real repo root.
