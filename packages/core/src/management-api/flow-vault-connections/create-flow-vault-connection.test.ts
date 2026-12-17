import { describe, expect, it } from "vitest";
import { buildCreateFlowVaultConnectionRequest } from "./create-flow-vault-connection.js";

describe("buildCreateFlowVaultConnectionRequest", () => {
  it("strips fields the API sets itself, so a pulled/copied record can be reused as a template", () => {
    const request = buildCreateFlowVaultConnectionRequest({
      name: "My Salesforce Connection",
      app_id: "SALESFORCE",
      id: "con_should-never-be-sent",
      environment: "production",
      account_name: "should-never-be-sent",
      ready: true,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      refreshed_at: "2026-01-01T00:00:00.000Z",
      fingerprint: "should-never-be-sent",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My Salesforce Connection",
      app_id: "SALESFORCE",
    });
  });

  it("keeps name/app_id/setup", () => {
    const request = buildCreateFlowVaultConnectionRequest({
      name: "My HTTP Connection",
      app_id: "HTTP",
      setup: { type: "BEARER", token: "a-token" },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(request.body).toEqual({
      name: "My HTTP Connection",
      app_id: "HTTP",
      setup: { type: "BEARER", token: "a-token" },
    });
  });
});
