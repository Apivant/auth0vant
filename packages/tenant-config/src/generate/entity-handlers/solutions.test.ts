import { existsSync, readFileSync, readdirSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { deriveActionName, writeAction } from "./actions.js";
import { deriveFlowName, writeFlow } from "./flows.js";
import { deriveFormName, writeForm } from "./forms.js";
import { handleSolution } from "./solutions.js";

vi.mock("node:fs", () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  readdirSync: vi.fn(),
}));
vi.mock("./actions.js", () => ({
  deriveActionName: vi.fn(),
  writeAction: vi.fn(),
}));
vi.mock("./flows.js", () => ({
  deriveFlowName: vi.fn(),
  writeFlow: vi.fn(),
}));
vi.mock("./forms.js", () => ({
  deriveFormName: vi.fn(),
  writeForm: vi.fn(),
}));

const mockExistsSync = vi.mocked(existsSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockReaddirSync = vi.mocked(readdirSync);
const mockDeriveActionName = vi.mocked(deriveActionName);
const mockWriteAction = vi.mocked(writeAction);
const mockDeriveFlowName = vi.mocked(deriveFlowName);
const mockWriteFlow = vi.mocked(writeFlow);
const mockDeriveFormName = vi.mocked(deriveFormName);
const mockWriteForm = vi.mocked(writeForm);

function fakePrompts(confirmed = true): PromptSession {
  return { confirm: vi.fn().mockResolvedValue(confirmed) } as unknown as PromptSession;
}

const templateDir = "/templates/Solution > Onboarding";
const templatesDir = "/templates";
const tenantDir = "/tenants/demo";

describe("handleSolution", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    mockDeriveActionName.mockReturnValue("derived-action-name");
    mockDeriveFlowName.mockReturnValue("derived-flow-name");
    mockDeriveFormName.mockReturnValue("derived-form-name");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("without solution.json", () => {
    it("falls back to scanning subdirectories and dispatches by type prefix", async () => {
      mockExistsSync.mockReturnValue(false);
      mockReaddirSync.mockReturnValue([
        { name: "Action > Post-Login > Add Claims", isDirectory: () => true },
        { name: "Flow > Send Email", isDirectory: () => true },
        { name: "Something > Unknown", isDirectory: () => true },
        { name: ".hidden", isDirectory: () => true },
        { name: "not-a-dir", isDirectory: () => false },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ] as any);

      const prompts = fakePrompts();
      const created = await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(mockWriteAction).toHaveBeenCalledWith(
        `${templateDir}/Action > Post-Login > Add Claims`,
        tenantDir,
        "derived-action-name"
      );
      expect(mockWriteFlow).toHaveBeenCalledWith(
        `${templateDir}/Flow > Send Email`,
        tenantDir,
        "derived-flow-name",
        prompts
      );
      expect(mockWriteForm).not.toHaveBeenCalled();
      expect(console.log).toHaveBeenCalledWith(
        'Skipping unknown entity type: "Something > Unknown"'
      );
      // Both the Action and the Flow are reported - Form has no entityRegistry.ts entity yet, so
      // there's never anything for import to do with it.
      expect(created).toEqual([
        {
          entity: expect.objectContaining({ name: "actions" }),
          baseFileName: "derived-action-name",
        },
        {
          entity: expect.objectContaining({ name: "flows" }),
          baseFileName: "derived-flow-name",
        },
      ]);
    });
  });

  describe("with solution.json as an array", () => {
    it("verifies every referenced template exists before writing any of them", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Action > Post-Login > Add Claims`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify(["Action > Post-Login > Add Claims", "Flow > Missing Flow"])
      );

      await expect(
        handleSolution(templateDir, tenantDir, templatesDir, fakePrompts())
      ).rejects.toThrow(/Flow > Missing Flow/);

      expect(mockWriteAction).not.toHaveBeenCalled();
      expect(mockWriteFlow).not.toHaveBeenCalled();
    });

    it("writes each referenced template using its derived name once all exist", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return (
          path === `${templatesDir}/Action > Post-Login > Add Claims` ||
          path === `${templatesDir}/Flow > Send Email`
        );
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify(["Action > Post-Login > Add Claims", "Flow > Send Email"])
      );

      const prompts = fakePrompts();
      await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(mockWriteAction).toHaveBeenCalledWith(
        `${templatesDir}/Action > Post-Login > Add Claims`,
        tenantDir,
        "derived-action-name"
      );
      expect(mockWriteFlow).toHaveBeenCalledWith(
        `${templatesDir}/Flow > Send Email`,
        tenantDir,
        "derived-flow-name",
        prompts
      );
    });

    it("writes a Form entry too, reporting it as a CreatedRecord", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Form > Progressive Profiling`;
      });
      mockReadFileSync.mockReturnValue(JSON.stringify(["Form > Progressive Profiling"]));

      const prompts = fakePrompts();
      const created = await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(mockWriteForm).toHaveBeenCalledWith(
        `${templatesDir}/Form > Progressive Profiling`,
        tenantDir,
        "derived-form-name",
        prompts
      );
      expect(created).toEqual([
        {
          entity: expect.objectContaining({ name: "forms" }),
          baseFileName: "derived-form-name",
        },
      ]);
    });
  });

  describe("with solution.json as an object", () => {
    it("overrides the derived name with the customization value when provided", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Action > Post-Login > Add Claims`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          "Action > Post-Login > Add Claims": { name: "Custom Action Name" },
        })
      );

      await handleSolution(templateDir, tenantDir, templatesDir, fakePrompts());

      expect(mockWriteAction).toHaveBeenCalledWith(
        `${templatesDir}/Action > Post-Login > Add Claims`,
        tenantDir,
        "Custom Action Name"
      );
    });

    it("falls back to the derived name when no customization is given for an entry", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Action > Post-Login > Add Claims`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({ "Action > Post-Login > Add Claims": null })
      );

      await handleSolution(templateDir, tenantDir, templatesDir, fakePrompts());

      expect(mockWriteAction).toHaveBeenCalledWith(
        `${templatesDir}/Action > Post-Login > Add Claims`,
        tenantDir,
        "derived-action-name"
      );
    });
  });

  describe("with an optional entry", () => {
    it("writes the entity when the developer confirms", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Action > Post-Login > Add Claims`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          "Action > Post-Login > Add Claims": { optional: true },
        })
      );
      const prompts = fakePrompts(true);

      await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(prompts.confirm).toHaveBeenCalledWith('Create "derived-action-name"?');
      expect(mockWriteAction).toHaveBeenCalledWith(
        `${templatesDir}/Action > Post-Login > Add Claims`,
        tenantDir,
        "derived-action-name"
      );
    });

    it("skips writing the entity when the developer declines", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Action > Post-Login > Add Claims`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          "Action > Post-Login > Add Claims": { optional: true },
        })
      );

      await handleSolution(templateDir, tenantDir, templatesDir, fakePrompts(false));

      expect(mockWriteAction).not.toHaveBeenCalled();
      expect(console.log).toHaveBeenCalledWith('Skipping: "derived-action-name"');
    });

    it("does not prompt for entries without the optional flag", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Action > Post-Login > Add Claims`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify(["Action > Post-Login > Add Claims"])
      );
      const prompts = fakePrompts();

      await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(prompts.confirm).not.toHaveBeenCalled();
      expect(mockWriteAction).toHaveBeenCalled();
    });

    it("uses the overridden name in the confirmation prompt", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Action > Post-Login > Add Claims`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          "Action > Post-Login > Add Claims": {
            name: "Custom Action Name",
            optional: true,
          },
        })
      );
      const prompts = fakePrompts(true);

      await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(prompts.confirm).toHaveBeenCalledWith('Create "Custom Action Name"?');
    });
  });
});
