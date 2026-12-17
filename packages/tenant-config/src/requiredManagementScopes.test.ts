import { describe, expect, it } from "vitest";
import { ENTITY_REGISTRY } from "./entityRegistry.js";
import {
  computeRequiredManagementScopes,
  ENTITY_SCOPE_FAMILIES,
} from "./requiredManagementScopes.js";

describe("computeRequiredManagementScopes", () => {
  it("has a scope family registered for every entity in ENTITY_REGISTRY, and no extras", () => {
    // Catches the one way this file can silently drift from entityRegistry.ts: a new entity
    // added there without a matching scope family added here (or vice versa) -
    // computeRequiredManagementScopes has no way to notice that on its own, since it just
    // iterates whatever's already in ENTITY_SCOPE_FAMILIES.
    const registryNames = ENTITY_REGISTRY.map((entity) => entity.name).sort();
    const scopeNames = Object.keys(ENTITY_SCOPE_FAMILIES).sort();
    expect(scopeNames).toEqual(registryNames);
  });

  it("PULL includes only read scopes", () => {
    const scopes = computeRequiredManagementScopes("PULL");
    expect(scopes.length).toBeGreaterThan(0);
    expect(scopes.every((s) => s.startsWith("read:"))).toBe(true);
  });

  it("PUSH adds create/update but no delete scopes", () => {
    const scopes = computeRequiredManagementScopes("PUSH");
    expect(scopes).toContain("create:clients");
    expect(scopes).toContain("update:clients");
    expect(scopes).not.toContain("delete:clients");
  });

  it("DELETE adds delete scopes on top of PUSH's own", () => {
    const pushScopes = computeRequiredManagementScopes("PUSH");
    const deleteScopes = computeRequiredManagementScopes("DELETE");
    for (const scope of pushScopes) {
      expect(deleteScopes).toContain(scope);
    }
    expect(deleteScopes).toContain("delete:clients");
    expect(deleteScopes).toContain("delete:client_grants");
  });

  it("mfa's three underlying resources all contribute their own read scopes even for PULL", () => {
    const scopes = computeRequiredManagementScopes("PULL");
    expect(scopes).toContain("read:guardian_factors");
    expect(scopes).toContain("read:mfa_policies");
    expect(scopes).toContain("read:tenant_settings");
  });
});
