import { describe, expect, it } from "vitest";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { resolveCrossReferences } from "./resolveCrossReferences.js";

// Uses the real "forms"/"resource-servers" registry entries (not a fake EntityDefinition) - what
// actually matters here is resolveCrossReferences's own lookup logic (referenceMatchField vs.
// identifierField, the live-tenant query), not re-testing each entity's own list()/create()
// wiring, which already has its own tests. "resource-servers" is deliberately the one used for the
// no-referenceMatchField case below - "forms"/"clients" both set one (see entityRegistry.ts).
// A fake `api` stands in for the live tenant, the same way resolveActionModuleReferences.test.ts's
// own fakeApi does for action modules.
function fakeApi(options: {
  forms?: Record<string, unknown>[];
  resourceServers?: Record<string, unknown>[];
}): Auth0ManagementApiClient {
  return {
    forms: { list: async () => options.forms ?? [] },
    resourceServers: { list: async () => options.resourceServers ?? [] },
  } as unknown as Auth0ManagementApiClient;
}

describe("resolveCrossReferences", () => {
  it("returns the record unchanged when it has no cross-reference marker", async () => {
    const record = { name: "plain record" };
    await expect(resolveCrossReferences(fakeApi({}), record)).resolves.toBe(record);
  });

  it("resolves a marker embedded inside a code string against the live tenant by referenceMatchField", async () => {
    const api = fakeApi({ forms: [{ id: "form-123", name: "My Form" }] });

    const result = await resolveCrossReferences(api, {
      code: 'api.prompt.render("$$forms:My Form$$");',
    });

    expect(result).toEqual({ code: 'api.prompt.render("form-123");' });
  });

  it("falls back to identifierField for matching when referenceMatchField is unset", async () => {
    const api = fakeApi({
      resourceServers: [{ id: "rs-123", identifier: "https://api.example.com/" }],
    });

    const result = await resolveCrossReferences(api, {
      resource_server_id: "$$resource-servers:rs-123$$",
    });

    expect(result).toEqual({ resource_server_id: "rs-123" });
  });

  it("throws a clear error when the referenced entity isn't registered", async () => {
    await expect(
      resolveCrossReferences(fakeApi({}), { flow_id: "$$not-a-real-entity:X$$" })
    ).rejects.toThrow(/isn't a registered entity/);
  });

  it("throws a clear error when no record matches the marker's value yet", async () => {
    const api = fakeApi({ forms: [{ id: "form-123", name: "Some Other Form" }] });

    await expect(
      resolveCrossReferences(api, { code: '"$$forms:My Form$$"' })
    ).rejects.toThrow(/doesn't match any "forms" record on this tenant yet/);
  });
});
