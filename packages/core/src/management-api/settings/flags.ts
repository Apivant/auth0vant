import { debugLog } from "../../logger.js";

// Tenant flags are used for a mix of public and internal functionality. A GET response echoes
// back every flag currently set on the tenant, including internal/legacy ones that aren't part of
// the documented, writable set - PATCH rejects those with "Additional properties not allowed".
// Ported from auth0-deploy-cli's allowedTenantFlags (src/tools/auth0/handlers/tenant.ts), itself
// based on which flags are publicly documented:
// https://auth0.com/docs/api/management/v2#!/Tenants/patch_settings
const ALLOWED_TENANT_FLAGS = [
  "change_pwd_flow_v1",
  "enable_client_connections",
  "enable_apis_section",
  "enable_pipeline2",
  "enable_dynamic_client_registration",
  "allow_legacy_tokeninfo_endpoint",
  "enable_legacy_profile",
  "enable_idtoken_api2",
  "enable_public_signup_user_exists_error",
  "allow_legacy_delegation_grant_types",
  "allow_legacy_ro_grant_types",
  "enable_sso",
  "disable_clickjack_protection_headers",
  "no_disclose_enterprise_connections",
  "disable_management_api_sms_obfuscation",
  "enforce_client_authentication_on_passwordless_start",
  "trust_azure_adfs_email_verified_connection_property",
  "enable_adfs_waad_email_verification",
  "revoke_refresh_token_grant",
  "dashboard_log_streams_next",
  "dashboard_insights_view",
  "disable_fields_map_fix",
  "require_pushed_authorization_requests",
  "mfa_show_factor_list_on_enrollment",
  "improved_signup_bot_detection_in_classic",
  "use_scope_descriptions_for_consent",
] as const;

// Applied on write only - a pulled settings record keeps every flag Auth0 returned (see
// index.ts), and this filters out the ones PATCH won't accept right before the request is built.
export function removeUnwritableTenantFlags(
  flags: Record<string, unknown>,
  context: string
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flags)) {
    if ((ALLOWED_TENANT_FLAGS as readonly string[]).includes(key)) {
      result[key] = value;
    } else {
      debugLog(`[${context}] stripping "flags.${key}" - not accepted on this call`);
    }
  }
  return result;
}
