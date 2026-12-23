import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import {
  deriveActionModuleName,
  handleActionModule,
  writeActionModule,
} from "./actionModules.js";

vi.mock("node:fs", () => ({
  copyFileSync: vi.fn(),
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

const mockCopyFileSync = vi.mocked(copyFileSync);
const mockExistsSync = vi.mocked(existsSync);
const mockMkdirSync = vi.mocked(mkdirSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockWriteFileSync = vi.mocked(writeFileSync);

function fakePrompts(nameInput = ""): PromptSession {
  return { text: vi.fn().mockResolvedValue(nameInput) } as unknown as PromptSession;
}

const templateMetadata = {
  name: "logger",
  dependencies: [],
  secrets: [{ name: "DEBUG_MODE", value: "true" }],
};

describe("deriveActionModuleName", () => {
  it("returns the folder name after the 'Action Module > ' prefix, lowercased", () => {
    expect(deriveActionModuleName("/templates/Action Module > Logger")).toBe("logger");
  });

  it("rejoins any additional ' > ' segments, lowercased", () => {
    expect(deriveActionModuleName("/templates/Action Module > Utils > HTTP")).toBe(
      "utils > http"
    );
  });
});

describe("writeActionModule / handleActionModule", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function stubTemplateFiles(): void {
    mockExistsSync.mockImplementation(
      (path) =>
        typeof path === "string" &&
        (path.endsWith("metadata.json") || path.endsWith("code.js"))
    );
    mockReadFileSync.mockReturnValue(JSON.stringify(templateMetadata));
  }

  it("throws when metadata.json is missing from the template", async () => {
    mockExistsSync.mockReturnValue(false);

    await expect(
      handleActionModule(
        "/tenants/demo",
        "/templates/Action Module > Logger",
        fakePrompts()
      )
    ).rejects.toThrow(/No metadata\.json found/);
  });

  it("throws when code.js is missing from the template", async () => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("metadata.json")
    );

    await expect(
      handleActionModule(
        "/tenants/demo",
        "/templates/Action Module > Logger",
        fakePrompts()
      )
    ).rejects.toThrow(/No code\.js found/);
  });

  it("throws when the output directory already exists", async () => {
    mockExistsSync.mockReturnValue(true);

    await expect(
      handleActionModule(
        "/tenants/demo",
        "/templates/Action Module > Logger",
        fakePrompts()
      )
    ).rejects.toThrow(/Directory already exists/);
  });

  it("defaults the name to the lowercased template folder name when no input given", async () => {
    stubTemplateFiles();

    await handleActionModule(
      "/tenants/demo",
      "/templates/Action Module > Logger",
      fakePrompts()
    );

    const [outputPath] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/action-modules/logger/metadata.json");
  });

  it("uses the provided name over the folder default", async () => {
    stubTemplateFiles();

    await handleActionModule(
      "/tenants/demo",
      "/templates/Action Module > Logger",
      fakePrompts("my-logger")
    );

    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/action-modules/my-logger/metadata.json");
    expect(JSON.parse(contents as string).name).toBe("my-logger");
  });

  it("reports the written record so generate can offer to import it", async () => {
    stubTemplateFiles();

    const created = await handleActionModule(
      "/tenants/demo",
      "/templates/Action Module > Logger",
      fakePrompts("my-logger")
    );

    expect(created).toEqual([
      {
        entity: expect.objectContaining({ name: "action-modules" }),
        baseFileName: "my-logger",
      },
    ]);
  });

  it("throws when the given name doesn't match the Management API's module name pattern", async () => {
    stubTemplateFiles();

    await expect(
      handleActionModule(
        "/tenants/demo",
        "/templates/Action Module > Logger",
        fakePrompts("Bad Name!")
      )
    ).rejects.toThrow(/Action module name must match/);
  });

  it("rejects a name starting with '_' or '-', even though those are allowed later in the name", async () => {
    stubTemplateFiles();

    await expect(
      handleActionModule(
        "/tenants/demo",
        "/templates/Action Module > Logger",
        fakePrompts("-logger")
      )
    ).rejects.toThrow(/Action module name must match/);
  });

  it("strips the template's own name/code/id and never adds a code property of its own", () => {
    stubTemplateFiles();

    writeActionModule("/templates/Action Module > Logger", "/tenants/demo", "logger");

    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string)).toEqual({
      dependencies: [],
      secrets: [{ name: "DEBUG_MODE", value: "true" }],
      name: "logger",
    });
  });

  it("copies code.js into the new module's own directory", () => {
    stubTemplateFiles();

    writeActionModule("/templates/Action Module > Logger", "/tenants/demo", "logger");

    expect(mockCopyFileSync).toHaveBeenCalledWith(
      "/templates/Action Module > Logger/code.js",
      "/tenants/demo/action-modules/logger/code.js"
    );
  });

  it("creates the module's output directory", () => {
    stubTemplateFiles();

    writeActionModule("/templates/Action Module > Logger", "/tenants/demo", "logger");

    expect(mockMkdirSync).toHaveBeenCalledWith("/tenants/demo/action-modules/logger", {
      recursive: true,
    });
  });

  describe("with no template (blank)", () => {
    it("requires a name - no folder name to default to", async () => {
      await expect(
        handleActionModule("/tenants/demo", undefined, fakePrompts())
      ).rejects.toThrow("An action module name is required.");
    });

    it("writes just a name and an empty code.js stub", async () => {
      mockExistsSync.mockReturnValue(false);

      await handleActionModule("/tenants/demo", undefined, fakePrompts("my-logger"));

      const [metadataPath, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(metadataPath).toBe("/tenants/demo/action-modules/my-logger/metadata.json");
      expect(JSON.parse(contents as string)).toEqual({ name: "my-logger" });

      const [codePath, codeContents] = mockWriteFileSync.mock.calls[1]!;
      expect(codePath).toBe("/tenants/demo/action-modules/my-logger/code.js");
      expect(codeContents).toBe("module.exports = {};\n");
    });

    it("throws when the output directory already exists", async () => {
      mockExistsSync.mockReturnValue(true);

      await expect(
        handleActionModule("/tenants/demo", undefined, fakePrompts("my-logger"))
      ).rejects.toThrow(/Directory already exists/);
    });
  });
});
