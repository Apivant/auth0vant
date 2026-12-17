export type TenantType = "PUSH" | "PULL" | "DELETE";

export function isTenantType(value: string): value is TenantType {
  return value === "PUSH" || value === "PULL" || value === "DELETE";
}

export const TENANT_TYPE_OPTIONS: { label: string; value: TenantType }[] = [
  { label: "PULL - read-only, this project never deploys config changes", value: "PULL" },
  { label: "PUSH - read/write, this project can deploy config changes", value: "PUSH" },
  {
    label:
      "DELETE - destructive, this project can permanently delete records from the tenant",
    value: "DELETE",
  },
];
