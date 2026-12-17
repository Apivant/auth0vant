import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { handleResourceServer } from "./resourceServers.js";

vi.mock("node:fs", () => ({
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

const mockExistsSync = vi.mocked(existsSync);
const mockMkdirSync = vi.mocked(mkdirSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockWriteFileSync = vi.mocked(writeFileSync);

function fakePrompts(): PromptSession {
  return {
    text: vi.fn().mockResolvedValue(""),
    confirm: vi.fn().mockResolvedValue(false),
  } as unknown as PromptSession;
}

const template = {
  name: "Generic user API",
  identifier: "https://api.apivant.dev",
  allow_offline_access: true,
};

describe("handleResourceServer", () => {
  beforeEach(() => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("api.json")
    );
    mockReadFileSync.mockReturnValue(JSON.stringify(template));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads api.json from the template directory", async () => {
    await handleResourceServer(
      "/tenants/demo",
      "/templates/API > Generic for users",
      fakePrompts()
    );
    expect(mockReadFileSync).toHaveBeenCalledWith(
      "/templates/API > Generic for users/api.json",
      "utf-8"
    );
  });

  it("defaults the name and identifier to the template's own values when no input given", async () => {
    await handleResourceServer(
      "/tenants/demo",
      "/templates/API > Generic for users",
      fakePrompts()
    );
    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/resource-servers/Generic user API.json");
    const written = JSON.parse(contents as string);
    expect(written.name).toBe("Generic user API");
    expect(written.identifier).toBe("https://api.apivant.dev");
  });

  it("uses the provided name and identifier over the template defaults", async () => {
    const prompts = fakePrompts();
    vi.mocked(prompts.text)
      .mockResolvedValueOnce("My API")
      .mockResolvedValueOnce("https://api.example.com");

    const created = await handleResourceServer(
      "/tenants/demo",
      "/templates/API > Generic for users",
      prompts
    );

    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/resource-servers/My API.json");
    const written = JSON.parse(contents as string);
    expect(written.name).toBe("My API");
    expect(written.identifier).toBe("https://api.example.com");
    expect(created).toEqual([
      {
        entity: expect.objectContaining({ name: "resource-servers" }),
        baseFileName: "My API",
      },
    ]);
  });

  it("creates the resource-servers directory if it doesn't exist yet", async () => {
    await handleResourceServer(
      "/tenants/demo",
      "/templates/API > Generic for users",
      fakePrompts()
    );
    expect(mockMkdirSync).toHaveBeenCalledWith("/tenants/demo/resource-servers", {
      recursive: true,
    });
  });

  it("throws when api.json is missing", async () => {
    mockExistsSync.mockReturnValue(false);
    await expect(
      handleResourceServer(
        "/tenants/demo",
        "/templates/API > Generic for users",
        fakePrompts()
      )
    ).rejects.toThrow("No api.json found");
  });

  it("throws when the output file already exists", async () => {
    mockExistsSync.mockReturnValue(true);
    await expect(
      handleResourceServer(
        "/tenants/demo",
        "/templates/API > Generic for users",
        fakePrompts()
      )
    ).rejects.toThrow("File already exists");
  });

  describe("with no template (blank)", () => {
    it("prompts directly for name and identifier, with no defaults", async () => {
      mockExistsSync.mockReturnValue(false);
      const prompts = fakePrompts();
      vi.mocked(prompts.text)
        .mockResolvedValueOnce("My Blank API")
        .mockResolvedValueOnce("https://blank.example.com");

      await handleResourceServer("/tenants/demo", undefined, prompts);

      expect(prompts.text).toHaveBeenNthCalledWith(1, "API name");
      expect(prompts.text).toHaveBeenNthCalledWith(2, "Identifier / audience");
      const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(outputPath).toBe("/tenants/demo/resource-servers/My Blank API.json");
      expect(JSON.parse(contents as string)).toEqual({
        name: "My Blank API",
        identifier: "https://blank.example.com",
      });
    });

    it("requires a name", async () => {
      mockExistsSync.mockReturnValue(false);
      await expect(
        handleResourceServer("/tenants/demo", undefined, fakePrompts())
      ).rejects.toThrow("An API name is required.");
    });

    it("requires an identifier", async () => {
      mockExistsSync.mockReturnValue(false);
      const prompts = fakePrompts();
      vi.mocked(prompts.text)
        .mockResolvedValueOnce("My Blank API")
        .mockResolvedValueOnce("");

      await expect(
        handleResourceServer("/tenants/demo", undefined, prompts)
      ).rejects.toThrow("An identifier is required.");
    });
  });
});
