// Fields a get response has that don't belong in a local config file.
//
// `error_page`/`guardian_mfa_page`/`change_password` all still come back with real HTML content
// on every GET (confirmed against the SDK's actual TenantSettingsErrorPage/
// TenantSettingsGuardianPage/TenantSettingsPasswordPage types - each carries its own `html`
// field), redundant with this project's own dedicated page/prompt handling (see
// packages/tenant-config/src/validate/entity-handlers/errorPageTemplate/) - keeping them would
// just bloat every pulled settings file with legacy page markup nobody edits here.
export const SETTINGS_EXPORT_EXCLUDED_FIELDS = [
  "error_page",
  "guardian_mfa_page",
  "change_password",
] as const;
