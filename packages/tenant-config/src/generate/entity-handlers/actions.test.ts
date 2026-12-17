import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import {
  deriveActionName,
  handleAction,
  selectActionModules,
  writeAction,
} from "./actions.js";

vi.mock("node:fs", () => ({
  copyFileSync: vi.fn(),
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  readdirSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

const mockCopyFileSync = vi.mocked(copyFileSync);
const mockExistsSync = vi.mocked(existsSync);
const mockMkdirSync = vi.mocked(mkdirSync);
const mockReaddirSync = vi.mocked(readdirSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockWriteFileSync = vi.mocked(writeFileSync);

function fakeDirent(name: string): ReturnType<typeof readdirSync>[number] {
  return { name, isDirectory: () => true } as unknown as ReturnType<
    typeof readdirSync
  >[number];
}

// `confirm` defaults to false ("no local action-modules to offer, or none wanted") - every
// existing test below never has an action-modules directory in the first place (stubTemplateFiles
// only recognizes metadata.json/code.js paths as existing), so selectActionModules short-circuits
// before ever reaching a real confirm/select call.
function fakePrompts(nameInput = ""): PromptSession {
  return {
    text: vi.fn().mockResolvedValue(nameInput),
    confirm: vi.fn().mockResolvedValue(false),
    select: vi.fn(),
  } as unknown as PromptSession;
}

const templateMetadata = {
  runtime: "node22",
  status: "built",
  dependencies: [],
  secrets: [],
  supported_triggers: [{ id: "post-login", version: "v3" }],
  deployed: true,
};

describe("deriveActionName", () => {
  it("brackets the trigger and joins the remaining segments as the subname", () => {
    expect(deriveActionName("/templates/Action > Post-Login > Testing")).toBe(
      "[Post-Login] Testing"
    );
  });

  it("rejoins any additional ' > ' segments into the subname", () => {
    expect(
      deriveActionName("/templates/Action > Post-Login > Add Custom Claims > v2")
    ).toBe("[Post-Login] Add Custom Claims > v2");
  });
});

describe("writeAction / handleAction", () => {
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
      handleAction(
        "/tenants/demo",
        "/templates/Action > Post-Login > Testing",
        fakePrompts()
      )
    ).rejects.toThrow(/No metadata\.json found/);
  });

  it("throws when code.js is missing from the template", async () => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("metadata.json")
    );

    await expect(
      handleAction(
        "/tenants/demo",
        "/templates/Action > Post-Login > Testing",
        fakePrompts()
      )
    ).rejects.toThrow(/No code\.js found/);
  });

  it("throws when the output directory already exists", async () => {
    mockExistsSync.mockReturnValue(true);
    mockReaddirSync.mockReturnValue([]);

    await expect(
      handleAction(
        "/tenants/demo",
        "/templates/Action > Post-Login > Testing",
        fakePrompts()
      )
    ).rejects.toThrow(/Directory already exists/);
  });

  it("defaults the name to the derived [trigger] subname when no input given", async () => {
    stubTemplateFiles();

    await handleAction(
      "/tenants/demo",
      "/templates/Action > Post-Login > Testing",
      fakePrompts()
    );

    const [outputPath] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/actions/[Post-Login] Testing/metadata.json");
  });

  it("reports the written record so generate can offer to import it", async () => {
    stubTemplateFiles();

    const created = await handleAction(
      "/tenants/demo",
      "/templates/Action > Post-Login > Testing",
      fakePrompts("My Custom Action")
    );

    expect(created).toEqual([
      {
        entity: expect.objectContaining({ name: "actions" }),
        baseFileName: "My Custom Action",
      },
    ]);
  });

  it("uses the provided name over the derived default", async () => {
    stubTemplateFiles();

    await handleAction(
      "/tenants/demo",
      "/templates/Action > Post-Login > Testing",
      fakePrompts("My Custom Action")
    );

    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/actions/My Custom Action/metadata.json");
    expect(JSON.parse(contents as string).name).toBe("My Custom Action");
  });

  it("throws when the given name isn't a valid filename", async () => {
    stubTemplateFiles();

    await expect(
      handleAction(
        "/tenants/demo",
        "/templates/Action > Post-Login > Testing",
        fakePrompts("bad/name")
      )
    ).rejects.toThrow(/Invalid name for a filename/);
  });

  it("strips the template's own name/code/id and never adds a code property of its own", () => {
    stubTemplateFiles();

    writeAction(
      "/templates/Action > Post-Login > Testing",
      "/tenants/demo",
      "[Post-Login] Testing"
    );

    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string)).toEqual({
      runtime: "node22",
      status: "built",
      dependencies: [],
      secrets: [],
      supported_triggers: [{ id: "post-login", version: "v3" }],
      deployed: true,
      name: "[Post-Login] Testing",
    });
  });

  it("copies code.js into the new action's own directory", () => {
    stubTemplateFiles();

    writeAction(
      "/templates/Action > Post-Login > Testing",
      "/tenants/demo",
      "[Post-Login] Testing"
    );

    expect(mockCopyFileSync).toHaveBeenCalledWith(
      "/templates/Action > Post-Login > Testing/code.js",
      "/tenants/demo/actions/[Post-Login] Testing/code.js"
    );
  });

  it("creates the action's output directory", () => {
    stubTemplateFiles();

    writeAction(
      "/templates/Action > Post-Login > Testing",
      "/tenants/demo",
      "[Post-Login] Testing"
    );

    expect(mockMkdirSync).toHaveBeenCalledWith(
      "/tenants/demo/actions/[Post-Login] Testing",
      { recursive: true }
    );
  });

  it("writes the chosen modules into modules[] with no version number", () => {
    stubTemplateFiles();

    writeAction(
      "/templates/Action > Post-Login > Testing",
      "/tenants/demo",
      "[Post-Login] Testing",
      [{ module_name: "logger" }]
    );

    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string).modules).toEqual([{ module_name: "logger" }]);
  });

  it("leaves modules out of the output entirely when none are chosen", () => {
    stubTemplateFiles();

    writeAction(
      "/templates/Action > Post-Login > Testing",
      "/tenants/demo",
      "[Post-Login] Testing"
    );

    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string)).not.toHaveProperty("modules");
  });

  describe("with no template (blank)", () => {
    // select is only ever asked for the trigger in this path (no action-modules directory exists
    // in these tests, so selectActionModules never reaches its own select/confirm calls) - text
    // is only ever asked for the name, and always comes after the trigger (see handleAction).
    function fakeBlankPrompts(nameInput: string, triggerLabel: string): PromptSession {
      return {
        text: vi.fn().mockResolvedValue(nameInput),
        confirm: vi.fn().mockResolvedValue(false),
        select: vi.fn().mockImplementation(async (_label: string, options) => {
          const found = (options as { label: string; value: unknown }[]).find((o) =>
            o.label.startsWith(triggerLabel)
          );
          if (!found)
            throw new Error(`No trigger option starting with "${triggerLabel}"`);
          return found.value;
        }),
      } as unknown as PromptSession;
    }

    it("asks for the trigger before the name, and suggests a name built from it", async () => {
      mockExistsSync.mockReturnValue(false);
      const prompts = fakeBlankPrompts("", "Post Login");

      await handleAction("/tenants/demo", undefined, prompts);

      expect(prompts.select).toHaveBeenCalledWith(
        "Which trigger does this action run on?",
        expect.anything()
      );
      expect(prompts.text).toHaveBeenCalledWith(
        "Action name (default: [Post Login] [00] Testing)"
      );
      // select (trigger) resolves before text (name) is ever asked.
      const selectOrder = vi.mocked(prompts.select).mock.invocationCallOrder[0]!;
      const textOrder = vi.mocked(prompts.text).mock.invocationCallOrder[0]!;
      expect(selectOrder).toBeLessThan(textOrder);
    });

    it("uses the suggested [Trigger] [00] Testing name when none is typed", async () => {
      mockExistsSync.mockReturnValue(false);

      await handleAction("/tenants/demo", undefined, fakeBlankPrompts("", "Post Login"));

      const [metadataPath, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(metadataPath).toBe(
        "/tenants/demo/actions/[Post Login] [00] Testing/metadata.json"
      );
      expect(JSON.parse(contents as string).name).toBe("[Post Login] [00] Testing");
    });

    it("writes supported_triggers from the chosen trigger and a matching onExecute stub", async () => {
      mockExistsSync.mockReturnValue(false);

      await handleAction(
        "/tenants/demo",
        undefined,
        fakeBlankPrompts("My Blank Action", "Post Login")
      );

      const [metadataPath, contents] = mockWriteFileSync.mock.calls[0]!;
      expect(metadataPath).toBe("/tenants/demo/actions/My Blank Action/metadata.json");
      expect(JSON.parse(contents as string)).toEqual({
        name: "My Blank Action",
        supported_triggers: [{ id: "post-login", version: "v3" }],
      });

      const [codePath, code] = mockWriteFileSync.mock.calls[1]!;
      expect(codePath).toBe("/tenants/demo/actions/My Blank Action/code.js");
      expect(code).toBe("exports.onExecutePostLogin = async (event, api) => {\n};\n");
    });

    it("derives the right onExecute name for a hyphenated trigger id", async () => {
      mockExistsSync.mockReturnValue(false);

      await handleAction(
        "/tenants/demo",
        undefined,
        fakeBlankPrompts("Token Exchange Action", "Custom Token Exchange")
      );

      const [, code] = mockWriteFileSync.mock.calls[1]!;
      expect(code).toBe(
        "exports.onExecuteCustomTokenExchange = async (event, api) => {\n};\n"
      );
    });

    it("throws when the output directory already exists", async () => {
      mockExistsSync.mockReturnValue(true);
      mockReaddirSync.mockReturnValue([]);

      await expect(
        handleAction(
          "/tenants/demo",
          undefined,
          fakeBlankPrompts("My Action", "Post Login")
        )
      ).rejects.toThrow(/Directory already exists/);
    });
  });
});

describe("selectActionModules", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns no modules, without prompting at all, when no action-modules directory exists locally", async () => {
    mockExistsSync.mockReturnValue(false);
    const prompts = {
      confirm: vi.fn(),
      select: vi.fn(),
    } as unknown as PromptSession;

    const modules = await selectActionModules("/tenants/demo", prompts);

    expect(modules).toEqual([]);
    expect(prompts.confirm).not.toHaveBeenCalled();
  });

  it("returns no modules when the user declines, despite local modules existing", async () => {
    mockExistsSync.mockReturnValue(true);
    mockReaddirSync.mockReturnValue([fakeDirent("logger")]);
    mockReadFileSync.mockReturnValue(JSON.stringify({ name: "logger" }));
    const prompts = {
      confirm: vi.fn().mockResolvedValue(false),
      select: vi.fn(),
    } as unknown as PromptSession;

    const modules = await selectActionModules("/tenants/demo", prompts);

    expect(modules).toEqual([]);
    expect(prompts.select).not.toHaveBeenCalled();
  });

  it("offers each local module by its real API name, not its directory name", async () => {
    mockExistsSync.mockReturnValue(true);
    mockReaddirSync.mockReturnValue([fakeDirent("Logger"), fakeDirent("other-dir")]);
    mockReadFileSync.mockImplementation((path) =>
      typeof path === "string" && path.includes("Logger")
        ? JSON.stringify({ name: "logger" })
        : JSON.stringify({ name: "ara-http" })
    );
    const select = vi
      .fn()
      .mockResolvedValueOnce("logger")
      .mockResolvedValueOnce("__done__");
    const prompts = {
      confirm: vi.fn().mockResolvedValue(true),
      select,
    } as unknown as PromptSession;

    const modules = await selectActionModules("/tenants/demo", prompts);

    expect(modules).toEqual([{ module_name: "logger" }]);
    const offered = select.mock.calls[0]![1] as { label: string; value: string }[];
    const offeredNames = offered.map((option) => option.value);
    expect(offeredNames).toContain("logger");
    expect(offeredNames).toContain("ara-http");
  });

  it("falls back to the directory name when a local module's metadata.json can't be read", async () => {
    mockExistsSync.mockReturnValue(true);
    mockReaddirSync.mockReturnValue([fakeDirent("logger")]);
    mockReadFileSync.mockImplementation(() => {
      throw new Error("ENOENT");
    });
    const select = vi.fn().mockResolvedValue("logger");
    const prompts = {
      confirm: vi.fn().mockResolvedValue(true),
      select,
    } as unknown as PromptSession;

    const modules = await selectActionModules("/tenants/demo", prompts);

    expect(modules).toEqual([{ module_name: "logger" }]);
  });
});
