// Fields a get/list response has that don't belong in a local config file.
//
// Unlike clients, there's no live secret to strip here: a module's `secrets` field (both in the
// SDK's generated ActionModuleSecret type and per the API docs) only ever returns
// { name, updated_at } - the value is write-only and never comes back on read, so there's nothing
// to accidentally leak onto disk. This hasn't been verified against a live call (see
// packages/core/src/management-api/AGENTS.md's "Read-path field handling" on why that matters) -
// confirm against a real tenant before trusting it fully.
//
// `latest_version` is a full duplicate of the latest published version's own
// code/dependencies/secrets, redundant with the draft's own top-level fields already in the
// record, and would double the size of every pulled file for no benefit.
//
// `latest_version_number` is excluded too (confirmed with the user, 2026-11-23): it's the
// currently-published version number, which changes on every publish regardless of whether this
// record's own content did - tracking it in local config would mean every pull after a publish
// shows a diff with nothing actually changed about the record itself. A push-time module-version
// reconciliation (bumping a referencing action's modules[].module_version_number) reads the new
// version number directly off publishVersion()'s own response instead of this field - see
// README.md's "Known gap, not yet designed".
export const ACTION_MODULE_EXPORT_EXCLUDED_FIELDS = [
  "latest_version",
  "latest_version_number",
] as const;
