import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { handleGrant, resolveOrCreateGrantForClient } from "./grants.js";

vi.mock("node:fs", () => ({
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(),
  readdirSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

const mockExistsSync = vi.mocked(existsSync);
const mockMkdirSync = vi.mocked(mkdirSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockReaddirSync = vi.mocked(readdirSync);
const mockWriteFileSync = vi.mocked(writeFileSync);

const client = { name: "My App", client_id: "client_abc123" };

function fakePrompts(opts: {
  select?: (label: string, options: { label: string; value: unknown }[]) => unknown;
  canCreateUsers?: boolean;
  canDeleteUsers?: boolean;
  text?: string;
}): PromptSession {
  const selectImpl =
    opts.select ??
    ((_label: string, options: { label: string; value: unknown }[]) => options[0]!.value);
  return {
    select: vi
      .fn()
      .mockImplementation(async (label, options) => selectImpl(label, options)),
    confirm: vi
      .fn()
      .mockResolvedValueOnce(opts.canCreateUsers ?? false)
      .mockResolvedValueOnce(opts.canDeleteUsers ?? false),
    text: vi.fn().mockResolvedValue(opts.text ?? ""),
  } as unknown as PromptSession;
}

describe("handleGrant", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("with a template", () => {
    const template = {
      client_id: "Client Name",
      audience: "https://{{TENANT_DOMAIN}}/api/v2/",
      scope: ["create:users", "delete:users", "read:users"],
    };

    function stub(): void {
      mockExistsSync.mockImplementation(
        (path) => typeof path === "string" && path.endsWith("clients")
      );
      mockReaddirSync.mockImplementation((dir) =>
        typeof dir === "string" && dir.endsWith("clients")
          ? (["My App.json"] as never)
          : (["Client Name.json"] as never)
      );
      mockReadFileSync.mockImplementation((path) =>
        typeof path === "string" && path.includes("clients")
          ? JSON.stringify(client)
          : JSON.stringify(template)
      );
    }

    it("reads the template's audience/scope, substituting the tenant domain and selected client", async () => {
      stub();

      await handleGrant(
        "/tenants/demo",
        "/templates/Grant > API access",
        "demo.us.auth0.com",
        fakePrompts({ canCreateUsers: true, canDeleteUsers: true })
      );

      const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(outputPath).toBe("/tenants/demo/grants/My App.json");
      expect(JSON.parse(contents as string)).toEqual({
        client_id: "client_abc123",
        audience: "https://demo.us.auth0.com/api/v2/",
        scope: ["create:users", "delete:users", "read:users"],
      });
    });

    it("removes create:users/delete:users scopes the user declines", async () => {
      stub();

      await handleGrant(
        "/tenants/demo",
        "/templates/Grant > API access",
        "demo.us.auth0.com",
        fakePrompts({ canCreateUsers: false, canDeleteUsers: false })
      );

      const [, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(JSON.parse(contents as string).scope).toEqual(["read:users"]);
    });

    it("throws when no clients directory exists", async () => {
      mockExistsSync.mockReturnValue(false);

      await expect(
        handleGrant(
          "/tenants/demo",
          "/templates/Grant > API access",
          "demo.us.auth0.com",
          fakePrompts({})
        )
      ).rejects.toThrow("No clients directory found");
    });
  });

  describe("with no template (blank)", () => {
    function stub(resourceServers: { name: string; identifier: string }[] = []): void {
      mockExistsSync.mockImplementation(
        (path) =>
          typeof path === "string" &&
          (path.endsWith("clients") ||
            (resourceServers.length > 0 && path.endsWith("resource-servers")))
      );
      mockReaddirSync.mockImplementation((dir) => {
        if (typeof dir !== "string") return [] as never;
        if (dir.endsWith("clients")) return ["My App.json"] as never;
        if (dir.endsWith("resource-servers")) {
          return resourceServers.map((_, i) => `api${i}.json`) as never;
        }
        return [] as never;
      });
      mockReadFileSync.mockImplementation((path) => {
        if (typeof path !== "string") return "{}";
        if (path.includes("clients")) return JSON.stringify(client);
        const index = resourceServers.findIndex((_, i) => path.includes(`api${i}.json`));
        return index >= 0 ? JSON.stringify(resourceServers[index]) : "{}";
      });
    }

    it("builds scope directly from the create/delete choices - no template to filter", async () => {
      stub();

      const created = await handleGrant(
        "/tenants/demo",
        undefined,
        "demo.us.auth0.com",
        fakePrompts({
          canCreateUsers: true,
          canDeleteUsers: false,
          text: "https://api.example.com",
        })
      );

      const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(outputPath).toBe("/tenants/demo/grants/My App.json");
      expect(JSON.parse(contents as string)).toEqual({
        client_id: "client_abc123",
        audience: "https://api.example.com",
        scope: ["create:users"],
      });
      expect(created).toEqual([
        { entity: expect.objectContaining({ name: "grants" }), baseFileName: "My App" },
      ]);
    });

    it("prompts for a free-text audience when no local resource-servers exist", async () => {
      stub();
      const prompts = fakePrompts({ text: "https://free-form.example.com" });

      await handleGrant("/tenants/demo", undefined, "demo.us.auth0.com", prompts);

      expect(prompts.text).toHaveBeenCalledWith(
        "API identifier / audience for this grant"
      );
      const [, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(JSON.parse(contents as string).audience).toBe(
        "https://free-form.example.com"
      );
    });

    it("offers local resource-servers to pick from when any exist", async () => {
      const apis = [{ name: "My API", identifier: "https://my-api.example.com" }];
      stub(apis);
      const prompts = fakePrompts({
        select: (label, options) =>
          label.includes("API")
            ? options.find(
                (o) => (o.value as (typeof apis)[0]).identifier === apis[0]!.identifier
              )!.value
            : options[0]!.value,
      });

      await handleGrant("/tenants/demo", undefined, "demo.us.auth0.com", prompts);

      const [, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(JSON.parse(contents as string).audience).toBe("https://my-api.example.com");
    });

    it("names the output file after the selected client, with no template filename to borrow", async () => {
      stub();

      await handleGrant(
        "/tenants/demo",
        undefined,
        "demo.us.auth0.com",
        fakePrompts({ text: "https://api.example.com" })
      );

      expect(mockWriteFileSync.mock.calls[0]![0]).toBe(
        "/tenants/demo/grants/My App.json"
      );
    });
  });

  it("writes a cross-reference marker when the selected client has no client_id yet", async () => {
    const newClient = { name: "New M2M App" };
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("clients")
    );
    mockReaddirSync.mockReturnValue(["New M2M App.json"] as never);
    mockReadFileSync.mockReturnValue(JSON.stringify(newClient));

    await handleGrant(
      "/tenants/demo",
      undefined,
      "demo.us.auth0.com",
      fakePrompts({ text: "https://api.example.com" })
    );

    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string).client_id).toBe("$$clients:New M2M App$$");
  });

  it("creates the grants directory if it doesn't exist yet", async () => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("clients")
    );
    mockReaddirSync.mockReturnValue(["My App.json"] as never);
    mockReadFileSync.mockReturnValue(JSON.stringify(client));

    await handleGrant(
      "/tenants/demo",
      undefined,
      "demo.us.auth0.com",
      fakePrompts({ text: "https://api.example.com" })
    );

    expect(mockMkdirSync).toHaveBeenCalledWith("/tenants/demo/grants", {
      recursive: true,
    });
  });
});

describe("resolveOrCreateGrantForClient", () => {
  const grantTemplate = {
    client_id: "Client Name",
    audience: "https://{{TENANT_DOMAIN}}/api/v2/",
    scope: ["read:users", "update:users"],
  };

  function stub(localGrants: Record<string, unknown>[]): void {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("grants")
    );
    mockReaddirSync.mockImplementation((dir) => {
      if (typeof dir !== "string") return [] as never;
      if (dir.endsWith("grants")) {
        return localGrants.map((_, i) => `grant${i}.json`) as never;
      }
      return ["Client Name-Auth0 Management API.json"] as never;
    });
    mockReadFileSync.mockImplementation((path) => {
      if (typeof path !== "string") return "{}";
      if (path.includes("Client Name-Auth0 Management API.json")) {
        return JSON.stringify(grantTemplate);
      }
      const index = localGrants.findIndex((_, i) => path.includes(`grant${i}.json`));
      return index >= 0 ? JSON.stringify(localGrants[index]) : "{}";
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers an existing grant for this exact client/audience covering the template's scope", async () => {
    stub([
      {
        client_id: "client-abc",
        audience: "https://demo.us.auth0.com/api/v2/",
        scope: ["read:users", "update:users", "extra:scope"],
      },
    ]);
    const prompts = {
      confirm: vi.fn().mockResolvedValue(true),
    } as unknown as PromptSession;

    const created = await resolveOrCreateGrantForClient(
      "/templates/Grant > Management API",
      "/tenants/demo",
      { name: "Existing App", client_id: "client-abc" },
      "demo.us.auth0.com",
      prompts
    );

    expect(created).toEqual([]);
    expect(mockWriteFileSync).not.toHaveBeenCalled();
  });

  it("creates a new grant when the user declines the existing match", async () => {
    stub([
      {
        client_id: "client-abc",
        audience: "https://demo.us.auth0.com/api/v2/",
        scope: ["read:users", "update:users"],
      },
    ]);
    const prompts = {
      confirm: vi.fn().mockResolvedValue(false),
    } as unknown as PromptSession;

    const created = await resolveOrCreateGrantForClient(
      "/templates/Grant > Management API",
      "/tenants/demo",
      { name: "Existing App", client_id: "client-abc" },
      "demo.us.auth0.com",
      prompts
    );

    expect(mockWriteFileSync).toHaveBeenCalled();
    expect(created).toEqual([
      {
        entity: expect.objectContaining({ name: "grants" }),
        baseFileName: "Existing App-Auth0 Management API",
      },
    ]);
  });

  it("does not match a grant missing a required scope, and creates one from the template", async () => {
    stub([
      {
        client_id: "client-abc",
        audience: "https://demo.us.auth0.com/api/v2/",
        scope: ["read:users"],
      },
    ]);
    const prompts = { confirm: vi.fn() } as unknown as PromptSession;

    const created = await resolveOrCreateGrantForClient(
      "/templates/Grant > Management API",
      "/tenants/demo",
      { name: "Existing App", client_id: "client-abc" },
      "demo.us.auth0.com",
      prompts
    );

    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(created).toHaveLength(1);
  });

  it("skips matching entirely and creates one, pointing at a cross-reference marker, for a not-yet-imported client", async () => {
    stub([]);
    const prompts = { confirm: vi.fn() } as unknown as PromptSession;

    await resolveOrCreateGrantForClient(
      "/templates/Grant > Management API",
      "/tenants/demo",
      { name: "New M2M App" },
      "demo.us.auth0.com",
      prompts
    );

    expect(prompts.confirm).not.toHaveBeenCalled();
    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string)).toEqual({
      client_id: "$$clients:New M2M App$$",
      audience: "https://demo.us.auth0.com/api/v2/",
      scope: ["read:users", "update:users"],
    });
  });
});
