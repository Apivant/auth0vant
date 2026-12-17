import { describe, expect, it } from "vitest";
import { buildUpdateFlowVaultConnectionRequest } from "./update-flow-vault-connection.js";

describe("buildUpdateFlowVaultConnectionRequest", () => {
  it("strips fields the API doesn't accept on update, including app_id - immutable once set", () => {
    const request = buildUpdateFlowVaultConnectionRequest("con_abc123", {
      name: "Renamed Connection",
      id: "con_abc123",
      app_id: "SALESFORCE",
      environment: "production",
      account_name: "should-never-be-sent",
      ready: true,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      refreshed_at: "2026-01-01T00:00:00.000Z",
      fingerprint: "should-never-be-sent",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({ name: "Renamed Connection" });
  });

  it("keeps name/setup", () => {
    const request = buildUpdateFlowVaultConnectionRequest("con_abc123", {
      name: "Renamed Connection",
      setup: { type: "BEARER", token: "a-new-token" },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "Renamed Connection",
      setup: { type: "BEARER", token: "a-new-token" },
    });
  });
});
