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
//
// `select` is asked for the trigger first, always (matched here by `triggerLabel`'s own label
// prefix) and, only when a template ends up getting offered for that trigger, a second time for
// "Select an Action:" (resolved here to `templateChoice` - a template's own name, or left
// `undefined` for "Blank (no template)"). Any other label is a bug in the test or the code under
// test, not something this helper should silently paper over.
function fakePrompts(
  nameInput = "",
  triggerLabel = "Post Login",
  templateChoice?: string
): PromptSession {
  return {
    text: vi.fn().mockResolvedValue(nameInput),
    confirm: vi.fn().mockResolvedValue(false),
    select: vi.fn().mockImplementation(async (label: string, options) => {
      if (label === "Which trigger does this action run on?") {
        const found = (options as { label: string; value: unknown }[]).find((o) =>
          o.label.startsWith(triggerLabel)
        );
        if (!found) throw new Error(`No trigger option starting with "${triggerLabel}"`);
        return found.value;
      }
      if (label === "Select an Action:") return templateChoice;
      throw new Error(`Unexpected select label: "${label}"`);
    }),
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

  it("throws when metadata.json is missing from the template", () => {
    mockExistsSync.mockReturnValue(false);

    expect(() =>
      writeAction(
        "/templates/Action > Post-Login > Testing",
        "/tenants/demo",
        "[Post-Login] Testing"
      )
    ).toThrow(/No metadata\.json found/);
  });

  it("throws when code.js is missing from the template", () => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("metadata.json")
    );

    expect(() =>
      writeAction(
        "/templates/Action > Post-Login > Testing",
        "/tenants/demo",
        "[Post-Login] Testing"
      )
    ).toThrow(/No code\.js found/);
  });

  it("throws when the output directory already exists", () => {
    mockExistsSync.mockReturnValue(true);

    expect(() =>
      writeAction(
        "/templates/Action > Post-Login > Testing",
        "/tenants/demo",
        "[Post-Login] Testing"
      )
    ).toThrow(/Directory already exists/);
  });

  it("asks for the trigger, then lists matching Actions (including Blank) for it", async () => {
    stubTemplateFiles();
    const prompts = fakePrompts("", "Post Login", "Action > Post-Login > Testing");

    await handleAction(
      "/tenants/demo",
      "/templates",
      ["Action > Post-Login > Testing"],
      prompts
    );

    expect(prompts.select).toHaveBeenCalledWith(
      "Which trigger does this action run on?",
      expect.anything()
    );
    const [, actionOptions] = vi.mocked(prompts.select).mock.calls[1]!;
    expect(actionOptions).toEqual([
      { label: "Blank (no template)", value: undefined },
      { label: "Testing", value: "Action > Post-Login > Testing" },
    ]);
  });

  it("defaults the name to the derived [trigger] subname when no input given", async () => {
    stubTemplateFiles();

    await handleAction(
      "/tenants/demo",
      "/templates",
      ["Action > Post-Login > Testing"],
      fakePrompts("", "Post Login", "Action > Post-Login > Testing")
    );

    const [outputPath] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/actions/[Post-Login] Testing/metadata.json");
  });

  it("reports the written record so generate can offer to import it", async () => {
    stubTemplateFiles();

    const created = await handleAction(
      "/tenants/demo",
      "/templates",
      ["Action > Post-Login > Testing"],
      fakePrompts("My Custom Action", "Post Login", "Action > Post-Login > Testing")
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
      "/templates",
      ["Action > Post-Login > Testing"],
      fakePrompts("My Custom Action", "Post Login", "Action > Post-Login > Testing")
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
        "/templates",
        ["Action > Post-Login > Testing"],
        fakePrompts("bad/name", "Post Login", "Action > Post-Login > Testing")
      )
    ).rejects.toThrow(/Invalid name for a filename/);
  });

  it("picking Blank for a trigger that also has templates still goes template-free", async () => {
    stubTemplateFiles();

    await handleAction(
      "/tenants/demo",
      "/templates",
      ["Action > Post-Login > Testing"],
      fakePrompts("My Blank Action", "Post Login", undefined)
    );

    const [metadataPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(metadataPath).toBe("/tenants/demo/actions/My Blank Action/metadata.json");
    expect(JSON.parse(contents as string)).toEqual({
      name: "My Blank Action",
      supported_triggers: [{ id: "post-login", version: "v3" }],
    });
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
    // No templatesDir at all (undefined) - selectActionTemplate short-circuits before ever
    // offering "Select an Action:", so `select` is only ever asked for the trigger in this path
    // (no action-modules directory exists in these tests either, so selectActionModules never
    // reaches its own select/confirm calls) - `text` is only ever asked for the name, and always
    // comes after the trigger (see handleAction).

    it("asks for the trigger before the name, and suggests a name built from it", async () => {
      mockExistsSync.mockReturnValue(false);
      const prompts = fakePrompts("", "Post Login");

      await handleAction("/tenants/demo", undefined, [], prompts);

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

      await handleAction("/tenants/demo", undefined, [], fakePrompts("", "Post Login"));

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
        [],
        fakePrompts("My Blank Action", "Post Login")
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
        [],
        fakePrompts("Token Exchange Action", "Custom Token Exchange")
      );

      const [, code] = mockWriteFileSync.mock.calls[1]!;
      expect(code).toBe(
        "exports.onExecuteCustomTokenExchange = async (event, api) => {\n};\n"
      );
    });

    it("re-prompts for a new name when the chosen one already has an action directory", async () => {
      mockExistsSync.mockImplementation(
        (path) => typeof path === "string" && path.endsWith("actions/Taken Name")
      );
      const prompts = {
        text: vi
          .fn()
          .mockResolvedValueOnce("Taken Name")
          .mockResolvedValueOnce("Free Name"),
        confirm: vi.fn().mockResolvedValue(false),
        select: vi.fn().mockImplementation(async (label: string, options) => {
          if (label !== "Which trigger does this action run on?")
            throw new Error(`Unexpected select label: "${label}"`);
          const found = (options as { label: string; value: unknown }[]).find((o) =>
            o.label.startsWith("Post Login")
          );
          if (!found) throw new Error('No trigger option starting with "Post Login"');
          return found.value;
        }),
      } as unknown as PromptSession;

      await handleAction("/tenants/demo", undefined, [], prompts);

      expect(prompts.text).toHaveBeenCalledTimes(2);
      const [metadataPath] = mockWriteFileSync.mock.calls[0]!;
      expect(metadataPath).toBe("/tenants/demo/actions/Free Name/metadata.json");
    });

    it("skips the template picker and goes straight to blank with --blank, even with matching templates", async () => {
      stubTemplateFiles();
      const prompts = fakePrompts("", "Post Login");

      await handleAction(
        "/tenants/demo",
        "/templates",
        ["Action > Post-Login > Testing"],
        prompts,
        true
      );

      expect(prompts.select).toHaveBeenCalledTimes(1);
      const [metadataPath] = mockWriteFileSync.mock.calls[0]!;
      expect(metadataPath).toBe(
        "/tenants/demo/actions/[Post Login] [00] Testing/metadata.json"
      );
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
