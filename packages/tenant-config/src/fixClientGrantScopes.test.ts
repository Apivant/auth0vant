import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import {
  buildDashboardUrl,
  createFileCache,
  createManagementApiClient,
  getClientCredentialsTokenResponse,
  printCallout,
  printStepDone,
  printStepInfo,
  printWarning,
} from "auth0vant/packages/core/src/index.js";
import { computeRequiredManagementScopes } from "./requiredManagementScopes.js";
import { fixClientGrantScopes } from "./fixClientGrantScopes.js";

vi.mock("auth0vant/packages/core/src/index.js", () => ({
  buildDashboardUrl: vi.fn(() => "https://example.auth0.com/dashboard"),
  createFileCache: vi.fn(),
  createManagementApiClient: vi.fn(),
  getClientCredentialsTokenResponse: vi.fn(),
  printCallout: vi.fn(),
  printStepDone: vi.fn(),
  printStepInfo: vi.fn(),
  printWarning: vi.fn(),
}));
vi.mock("./requiredManagementScopes.js", () => ({
  computeRequiredManagementScopes: vi.fn(),
}));

const mockBuildDashboardUrl = vi.mocked(buildDashboardUrl);
const mockCreateFileCache = vi.mocked(createFileCache);
const mockCreateManagementApiClient = vi.mocked(createManagementApiClient);
const mockGetClientCredentialsTokenResponse = vi.mocked(
  getClientCredentialsTokenResponse
);
const mockPrintCallout = vi.mocked(printCallout);
const mockPrintStepDone = vi.mocked(printStepDone);
const mockPrintStepInfo = vi.mocked(printStepInfo);
const mockPrintWarning = vi.mocked(printWarning);
const mockComputeRequiredManagementScopes = vi.mocked(computeRequiredManagementScopes);

const TOOL_SCOPES = ["read:client_grants", "update:client_grants"];

function fakeApi(grants: { id: string; scope: string[] }[]) {
  return {
    clientGrants: {
      list: vi.fn().mockResolvedValue(grants),
      update: vi.fn().mockResolvedValue(undefined),
    },
  };
}

function fakePrompts(confirmed = true): PromptSession {
  return { confirm: vi.fn().mockResolvedValue(confirmed) } as unknown as PromptSession;
}

function fakeCache() {
  return { read: vi.fn(), write: vi.fn(), clear: vi.fn() };
}

const baseParams = {
  domain: "example.auth0.com",
  clientId: "client-id",
  clientSecret: "client-secret",
  tenantType: "PUSH" as const,
  tenantDir: "/tenants/example",
};

describe("fixClientGrantScopes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBuildDashboardUrl.mockReturnValue("https://example.auth0.com/dashboard");
    mockComputeRequiredManagementScopes.mockReturnValue([
      "read:clients",
      "update:clients",
    ]);
  });

  it("stops without touching the grant or the cache when the token is missing a prerequisite scope", async () => {
    mockGetClientCredentialsTokenResponse.mockResolvedValue({
      access_token: "token",
      expires_in: 3600,
      scope: "read:client_grants",
    });
    const cache = fakeCache();
    mockCreateFileCache.mockReturnValue(cache);
    const prompts = fakePrompts();

    await fixClientGrantScopes({ ...baseParams, prompts });

    expect(mockPrintCallout).toHaveBeenCalled();
    expect(mockCreateManagementApiClient).not.toHaveBeenCalled();
    expect(cache.clear).not.toHaveBeenCalled();
  });

  it("does nothing when the grant's scopes already match", async () => {
    mockGetClientCredentialsTokenResponse.mockResolvedValue({
      access_token: "token",
      expires_in: 3600,
      scope: TOOL_SCOPES.join(" "),
    });
    const api = fakeApi([{ id: "grant-1", scope: ["read:clients", "update:clients"] }]);
    mockCreateManagementApiClient.mockReturnValue(api as never);
    const cache = fakeCache();
    mockCreateFileCache.mockReturnValue(cache);
    const prompts = fakePrompts();

    await fixClientGrantScopes({ ...baseParams, prompts });

    expect(mockPrintStepDone).toHaveBeenCalledWith(
      "Client grant scopes already match what this tool needs."
    );
    expect(api.clientGrants.update).not.toHaveBeenCalled();
    expect(cache.clear).not.toHaveBeenCalled();
  });

  it("leaves the grant and the cache alone when the user declines the fix", async () => {
    mockGetClientCredentialsTokenResponse.mockResolvedValue({
      access_token: "token",
      expires_in: 3600,
      scope: TOOL_SCOPES.join(" "),
    });
    const api = fakeApi([{ id: "grant-1", scope: ["read:clients"] }]);
    mockCreateManagementApiClient.mockReturnValue(api as never);
    const cache = fakeCache();
    mockCreateFileCache.mockReturnValue(cache);
    const prompts = fakePrompts(false);

    await fixClientGrantScopes({ ...baseParams, prompts });

    expect(mockPrintWarning).toHaveBeenCalled();
    expect(mockPrintStepInfo).toHaveBeenCalledWith("Skipped - scopes left as-is.");
    expect(api.clientGrants.update).not.toHaveBeenCalled();
    expect(cache.clear).not.toHaveBeenCalled();
  });

  it("updates the grant and clears the cached token once the user confirms a real change", async () => {
    mockGetClientCredentialsTokenResponse.mockResolvedValue({
      access_token: "token",
      expires_in: 3600,
      scope: TOOL_SCOPES.join(" "),
    });
    const api = fakeApi([{ id: "grant-1", scope: ["read:clients"] }]);
    mockCreateManagementApiClient.mockReturnValue(api as never);
    const cache = fakeCache();
    mockCreateFileCache.mockReturnValue(cache);
    const prompts = fakePrompts(true);

    await fixClientGrantScopes({ ...baseParams, prompts });

    expect(api.clientGrants.update).toHaveBeenCalledWith("grant-1", {
      scope: ["read:clients", "update:clients"],
    });
    expect(mockCreateFileCache).toHaveBeenCalledWith(
      "/tenants/example/.management-token.json"
    );
    expect(cache.clear).toHaveBeenCalled();
    expect(mockPrintStepDone).toHaveBeenCalledWith(
      "Updated client grant scopes for this PUSH tenant."
    );
  });
});
