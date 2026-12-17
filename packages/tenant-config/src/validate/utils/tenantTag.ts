export const TENANT_TAGS = ["dev", "stage", "prod"] as const;
export type TenantTag = (typeof TENANT_TAGS)[number];

// Accepts both the internal short form (TENANT_TAGS) and the longer, more readable form a tenant's
// .auth0vant.json is likely to use. Anything else (including the empty string) is not a tag -
// callers decide for themselves whether that's a no-op or a warning.
const LONG_FORM_TENANT_TAGS: Record<string, TenantTag> = {
  development: "dev",
  staging: "stage",
  production: "prod",
};

export function normalizeTenantTag(value: string): TenantTag | undefined {
  if ((TENANT_TAGS as readonly string[]).includes(value)) return value as TenantTag;
  return LONG_FORM_TENANT_TAGS[value];
}
