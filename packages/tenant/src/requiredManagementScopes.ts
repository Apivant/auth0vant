import type { TenantType } from "auth0vant/packages/core/src/index.js";

// One group of related scopes against a single underlying Management API resource family - e.g.
// clients' own read/create/update/delete:clients, or actions/action-modules/triggers' shared
// *:actions family. `read` is the only one every family actually has (every entity this tool
// pulls needs it); `create`/`update`/`delete` are omitted when the family's own API has no such
// operation (e.g. triggers can't be created or deleted - Auth0 fixes the set of trigger ids).
interface ScopeFamily {
  read: string;
  create?: string;
  update?: string;
  delete?: string;
}

// One entry per entity in entityRegistry.ts's ENTITY_REGISTRY, holding the scope family (or
// families - "mfa" alone spans three distinct Management API resources) its own
// list/get/create/update/delete calls actually require. Hand-maintained against the real
// requireScopes([...]) calls under packages/core/src/management-api/<entity>/*.ts - there's no
// single place that already carries entity name -> scope, so adding a new entity to
// ENTITY_REGISTRY means adding its scopes here too (nothing enforces that automatically).
//
// Keyed by ENTITY_REGISTRY's own `name` (not displayName) so this can be read alongside that
// registry without a lookup. "grants" below is this tool's ability to manage *other* clients'
// grants as a pullable/pushable entity - unrelated to this M2M application's own client grant,
// which is what computeRequiredManagementScopes' caller is adjusting.
// Exported only so requiredManagementScopes.test.ts can assert its keys stay in sync with
// ENTITY_REGISTRY's own entity names - nothing else should need the families directly, since
// computeRequiredManagementScopes below is the one real entry point.
export const ENTITY_SCOPE_FAMILIES: Record<string, ScopeFamily[]> = {
  "clients": [
    {
      read: "read:clients",
      create: "create:clients",
      update: "update:clients",
      delete: "delete:clients",
    },
  ],
  "custom-domains": [
    {
      read: "read:custom_domains",
      create: "create:custom_domains",
      update: "update:custom_domains",
      delete: "delete:custom_domains",
    },
  ],
  "resource-servers": [
    {
      read: "read:resource_servers",
      create: "create:resource_servers",
      update: "update:resource_servers",
      delete: "delete:resource_servers",
    },
  ],
  "grants": [
    {
      read: "read:client_grants",
      create: "create:client_grants",
      update: "update:client_grants",
      delete: "delete:client_grants",
    },
  ],
  // A role's permissions are read/added/removed through the same read:roles/update:roles pair as
  // the role resource itself - no separate scope family needed (see rolesEntity.ts's own
  // syncRolePermissions).
  "roles": [
    {
      read: "read:roles",
      create: "create:roles",
      update: "update:roles",
      delete: "delete:roles",
    },
  ],
  "event-streams": [
    {
      read: "read:event_streams",
      create: "create:event_streams",
      update: "update:event_streams",
      delete: "delete:event_streams",
    },
  ],
  // Both share the same *:actions family as triggers below - Auth0 doesn't split scopes by
  // action vs. action module vs. trigger binding.
  "action-modules": [
    {
      read: "read:actions",
      create: "create:actions",
      update: "update:actions",
      delete: "delete:actions",
    },
  ],
  "actions": [
    {
      read: "read:actions",
      create: "create:actions",
      update: "update:actions",
      delete: "delete:actions",
    },
  ],
  // No create/delete - trigger ids are fixed by Auth0 (see entityRegistry.ts's own comment);
  // only their ordered bindings list can be read/updated.
  "triggers": [{ read: "read:actions", update: "update:actions" }],
  "settings": [{ read: "read:tenant_settings", update: "update:tenant_settings" }],
  // error_page is a sub-object of tenant settings, not its own resource - same family as
  // "settings" above (see entityRegistry.ts's own note on why this entity is named "pages").
  "pages": [{ read: "read:tenant_settings", update: "update:tenant_settings" }],
  "branding-ulp": [
    { read: "read:branding", update: "update:branding", delete: "delete:branding" },
  ],
  "branding": [{ read: "read:branding", update: "update:branding" }],
  // No delete scope - there's no DELETE endpoint for this resource (see entityRegistry.ts's own
  // entry for "email-templates"). create:email_templates is still needed - updateEmailTemplateRecord
  // falls back to the real create endpoint on a 404.
  "email-templates": [
    {
      read: "read:email_templates",
      create: "create:email_templates",
      update: "update:email_templates",
    },
  ],
  // Both share the real /connections resource and its one read/create/update/delete:connections
  // scope family - see entityRegistry.ts's own note on why this is split into two entities. Each
  // also needs a second family for `options` specifically: confirmed by the user (2026-12-17)
  // against a real tenant - without it, a pull doesn't error, it just silently comes back with
  // `options` empty/incomplete (which for database-connections also means customScripts never
  // comes through). Not in this project's own mirrored OpenAPI reference
  // (tools/openapi/reference/connections.md) at all - a field-level scope Auth0 enforces outside
  // what the spec's own per-operation scope list captures. No delete variant exists for this one.
  "connections": [
    {
      read: "read:connections",
      create: "create:connections",
      update: "update:connections",
      delete: "delete:connections",
    },
    { read: "read:connections_options", update: "update:connections_options" },
  ],
  "database-connections": [
    {
      read: "read:connections",
      create: "create:connections",
      update: "update:connections",
      delete: "delete:connections",
    },
    { read: "read:connections_options", update: "update:connections_options" },
  ],
  // Unlike email-templates, this one has a real delete - see entityRegistry.ts's own entry.
  "email-provider": [
    {
      read: "read:email_provider",
      create: "create:email_provider",
      update: "update:email_provider",
      delete: "delete:email_provider",
    },
  ],
  "phone-templates": [
    {
      read: "read:phone_templates",
      create: "create:phone_templates",
      update: "update:phone_templates",
      delete: "delete:phone_templates",
    },
  ],
  "phone-provider": [
    {
      read: "read:phone_providers",
      create: "create:phone_providers",
      update: "update:phone_providers",
      delete: "delete:phone_providers",
    },
  ],
  // Guardian/MFA's "settings" sub-resource lives under /tenants/settings (tenant_settings), its
  // "policies" sub-resource has its own mfa_policies scope, and every other sub-resource
  // (factors, phone/email/push/duo providers) shares guardian_factors - see mfaEntity.ts's own
  // fetchMfaRecord for the full dispatch this mirrors.
  "mfa": [
    { read: "read:guardian_factors", update: "update:guardian_factors" },
    { read: "read:tenant_settings", update: "update:tenant_settings" },
    { read: "read:mfa_policies", update: "update:mfa_policies" },
  ],
  // All six sub-resources share the same read/update scope pair - see attackProtectionEntity.ts's
  // own fetchAttackProtectionRecord for the full dispatch this mirrors.
  "attack-protection": [
    { read: "read:attack_protection", update: "update:attack_protection" },
  ],
  // Same scope family as "attack-protection" just above - both of this entity's sub-resources
  // share it too (see riskAssessmentsEntity.ts's own fetchRiskAssessmentsRecord).
  "risk-assessments": [
    { read: "read:attack_protection", update: "update:attack_protection" },
  ],
  "prompts-partials": [{ read: "read:prompts", update: "update:prompts" }],
  "prompts-text": [{ read: "read:prompts", update: "update:prompts" }],
  "prompts-settings": [{ read: "read:prompts", update: "update:prompts" }],
  "flow-vault-connections": [
    {
      read: "read:flows_vault_connections",
      create: "create:flows_vault_connections",
      update: "update:flows_vault_connections",
      delete: "delete:flows_vault_connections",
    },
  ],
  "flows": [
    {
      read: "read:flows",
      create: "create:flows",
      update: "update:flows",
      delete: "delete:flows",
    },
  ],
  "forms": [
    {
      read: "read:forms",
      create: "create:forms",
      update: "update:forms",
      delete: "delete:forms",
    },
  ],
};

// What this tool's M2M application's own client grant should look like for a tenant of the given
// type - every entity's `read` scope always included, `create`/`update` added for PUSH and
// DELETE (PUSH can read and write; `delete` itself is never called by PUSH - only the separate
// `delete` command does, and it requires a DELETE tenant - see bootstrapTenant.ts's own
// assertWriteAccess/assertDeleteAccess), `delete` added only for DELETE. Sorted and deduplicated,
// since several entities share the same underlying scope (e.g. actions/action-modules/triggers
// all read/write *:actions).
export function computeRequiredManagementScopes(tenantType: TenantType): string[] {
  const scopes = new Set<string>();

  for (const families of Object.values(ENTITY_SCOPE_FAMILIES)) {
    for (const family of families) {
      scopes.add(family.read);
      if (tenantType === "PUSH" || tenantType === "DELETE") {
        if (family.create) scopes.add(family.create);
        if (family.update) scopes.add(family.update);
      }
      if (tenantType === "DELETE" && family.delete) {
        scopes.add(family.delete);
      }
    }
  }

  return [...scopes].sort();
}
