import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import {
  deriveClientName,
  handleClient,
  resolveOrCreateClient,
  writeClient,
} from "./clients.js";

vi.mock("node:fs", () => ({
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  readdirSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

const mockExistsSync = vi.mocked(existsSync);
const mockMkdirSync = vi.mocked(mkdirSync);
const mockReaddirSync = vi.mocked(readdirSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockWriteFileSync = vi.mocked(writeFileSync);

function fakePrompts(): PromptSession {
  return {
    text: vi.fn().mockResolvedValue(""),
    confirm: vi.fn().mockResolvedValue(false),
  } as unknown as PromptSession;
}

const template = {
  app_type: "regular_web",
  client_metadata: {},
};

describe("deriveClientName", () => {
  it("returns the folder name after the type prefix", () => {
    const name = deriveClientName("/templates/Client > Web Application");
    expect(name).toBe("Web Application");
  });

  it("rejoins any additional ' > ' segments", () => {
    const name = deriveClientName("/templates/Client > Group > Nested Name");
    expect(name).toBe("Group > Nested Name");
  });
});

describe("writeClient", () => {
  beforeEach(() => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("client.json")
    );
    mockReadFileSync.mockReturnValue(JSON.stringify(template));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // The case solutions.ts's own writeEntity relies on - a given name is used as-is, with no name
  // prompt at all (unlike handleClient, which always asks) - so a Solution's own "name" override
  // for a Client entry (e.g. "Generate users for backend testing"'s own
  // "Client > Web Application (embedded)" entry) is actually honored.
  it("writes the client under the given name without prompting for one", async () => {
    const prompts = fakePrompts();
    const created = await writeClient(
      "/templates/Client > Web Application",
      "/tenants/demo",
      "Custom Name From Solution",
      prompts
    );

    expect(prompts.text).not.toHaveBeenCalledWith(expect.stringContaining("App name"));
    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/clients/Custom Name From Solution.json");
    expect(JSON.parse(contents as string).name).toBe("Custom Name From Solution");
    expect(created).toEqual([
      {
        entity: expect.objectContaining({ name: "clients" }),
        baseFileName: "Custom Name From Solution",
      },
    ]);
  });
});

describe("resolveOrCreateClient", () => {
  const m2mTemplate = {
    app_type: "non_interactive",
    grant_types: ["client_credentials"],
    client_metadata: {},
  };

  function stub(localClients: Record<string, unknown>[]): void {
    mockExistsSync.mockImplementation((path) => {
      if (typeof path !== "string") return false;
      if (path.endsWith("client.json")) return true;
      if (path.endsWith("clients")) return true;
      return false;
    });
    mockReaddirSync.mockImplementation((dir) =>
      typeof dir === "string" && dir.endsWith("clients")
        ? (localClients.map((_, i) => `client${i}.json`) as never)
        : ([] as never)
    );
    mockReadFileSync.mockImplementation((path) => {
      if (typeof path !== "string") return "{}";
      if (path.endsWith("client.json") && !path.includes("/clients/")) {
        return JSON.stringify(m2mTemplate);
      }
      const index = localClients.findIndex((_, i) => path.includes(`client${i}.json`));
      return index >= 0 ? JSON.stringify(localClients[index]) : "{}";
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers an already-imported client of the same app_type/grant_types shape", async () => {
    stub([
      {
        name: "Existing M2M App",
        client_id: "client-abc",
        app_type: "non_interactive",
        grant_types: ["client_credentials", "implicit"],
      },
    ]);
    const prompts = {
      select: vi.fn().mockImplementation(async (_label, options) => options[0].value),
    } as unknown as PromptSession;

    const result = await resolveOrCreateClient(
      "/templates/Client > M2M Application",
      "/tenants/demo",
      "New M2M App",
      prompts
    );

    expect(result).toEqual({
      created: [],
      client: { name: "Existing M2M App", client_id: "client-abc" },
    });
    expect(mockWriteFileSync).not.toHaveBeenCalled();
  });

  it("does not match a client of a different app_type", async () => {
    stub([
      {
        name: "Regular Web App",
        client_id: "client-xyz",
        app_type: "regular_web",
        grant_types: ["authorization_code"],
      },
    ]);
    const prompts = fakePrompts();

    const result = await resolveOrCreateClient(
      "/templates/Client > M2M Application",
      "/tenants/demo",
      "New M2M App",
      prompts
    );

    expect(result.client).toEqual({ name: "New M2M App" });
    expect(mockWriteFileSync).toHaveBeenCalled();
  });

  it("falls straight to creating one when nothing of the same shape exists locally", async () => {
    stub([]);
    const select = vi.fn();
    const prompts = { ...fakePrompts(), select } as unknown as PromptSession;

    const result = await resolveOrCreateClient(
      "/templates/Client > M2M Application",
      "/tenants/demo",
      "New M2M App",
      prompts
    );

    expect(select).not.toHaveBeenCalled();
    expect(result.client).toEqual({ name: "New M2M App" });
  });

  it("creates a new client when the user picks that option over a match", async () => {
    stub([
      {
        name: "Existing M2M App",
        client_id: "client-abc",
        app_type: "non_interactive",
        grant_types: ["client_credentials"],
      },
    ]);
    const prompts = {
      select: vi
        .fn()
        .mockImplementation(async (_label, options) => options[options.length - 1].value),
      text: vi.fn().mockResolvedValue(""),
      confirm: vi.fn().mockResolvedValue(false),
    } as unknown as PromptSession;

    const result = await resolveOrCreateClient(
      "/templates/Client > M2M Application",
      "/tenants/demo",
      "New M2M App",
      prompts
    );

    expect(result.client).toEqual({ name: "New M2M App" });
    expect(mockWriteFileSync).toHaveBeenCalled();
  });
});

describe("handleClient", () => {
  beforeEach(() => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("client.json")
    );
    mockReadFileSync.mockReturnValue(JSON.stringify(template));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads client.json from the template directory", async () => {
    await handleClient(
      "/templates/Client > Web Application",
      "/tenants/demo",
      fakePrompts()
    );
    expect(mockReadFileSync).toHaveBeenCalledWith(
      "/templates/Client > Web Application/client.json",
      "utf-8"
    );
  });

  it("defaults the name to the template folder name when no input given", async () => {
    await handleClient(
      "/templates/Client > Web Application",
      "/tenants/demo",
      fakePrompts()
    );
    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/clients/Web Application.json");
    expect(JSON.parse(contents as string).name).toBe("Web Application");
  });

  it("uses the provided name over the folder default", async () => {
    const prompts = fakePrompts();
    vi.mocked(prompts.text).mockResolvedValueOnce("My Custom App");
    const created = await handleClient(
      "/templates/Client > Web Application",
      "/tenants/demo",
      prompts
    );
    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/clients/My Custom App.json");
    expect(JSON.parse(contents as string).name).toBe("My Custom App");
    expect(created).toEqual([
      {
        entity: expect.objectContaining({ name: "clients" }),
        baseFileName: "My Custom App",
      },
    ]);
  });

  it("throws when client.json is missing", async () => {
    mockExistsSync.mockReturnValue(false);
    await expect(
      handleClient("/templates/Client > Web Application", "/tenants/demo", fakePrompts())
    ).rejects.toThrow(/No client\.json found/);
  });

  it("throws when the output file already exists", async () => {
    mockExistsSync.mockImplementation((path) => {
      return (
        path === "/templates/Client > Web Application/client.json" ||
        path === "/tenants/demo/clients/Web Application.json"
      );
    });
    await expect(
      handleClient("/templates/Client > Web Application", "/tenants/demo", fakePrompts())
    ).rejects.toThrow(/File already exists/);
  });

  it("creates the clients directory when it does not exist", async () => {
    await handleClient(
      "/templates/Client > Web Application",
      "/tenants/demo",
      fakePrompts()
    );
    expect(mockMkdirSync).toHaveBeenCalledWith("/tenants/demo/clients", {
      recursive: true,
    });
  });
});
