import { existsSync, readFileSync, readdirSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { deriveActionName, writeAction } from "./actions.js";
import { deriveClientName, resolveOrCreateClient, writeClient } from "./clients.js";
import { deriveFlowName, writeFlow } from "./flows.js";
import { deriveFormName, writeForm } from "./forms.js";
import { handleGrant, resolveOrCreateGrantForClient } from "./grants.js";
import { handleSolution } from "./solutions.js";

vi.mock("node:fs", () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  readdirSync: vi.fn(),
}));
vi.mock("../../resolveTenantDomain.js", () => ({
  resolveTenantDomain: vi.fn().mockReturnValue("demo.us.auth0.com"),
}));
vi.mock("./actions.js", () => ({
  deriveActionName: vi.fn(),
  writeAction: vi.fn(),
}));
vi.mock("./clients.js", () => ({
  deriveClientName: vi.fn(),
  writeClient: vi.fn(),
  resolveOrCreateClient: vi.fn(),
}));
vi.mock("./flows.js", () => ({
  deriveFlowName: vi.fn(),
  writeFlow: vi.fn(),
}));
vi.mock("./forms.js", () => ({
  deriveFormName: vi.fn(),
  writeForm: vi.fn(),
}));
vi.mock("./grants.js", () => ({
  handleGrant: vi.fn(),
  resolveOrCreateGrantForClient: vi.fn(),
}));

const mockExistsSync = vi.mocked(existsSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockReaddirSync = vi.mocked(readdirSync);
const mockDeriveActionName = vi.mocked(deriveActionName);
const mockWriteAction = vi.mocked(writeAction);
const mockDeriveClientName = vi.mocked(deriveClientName);
const mockWriteClient = vi.mocked(writeClient);
const mockResolveOrCreateClient = vi.mocked(resolveOrCreateClient);
const mockDeriveFlowName = vi.mocked(deriveFlowName);
const mockWriteFlow = vi.mocked(writeFlow);
const mockDeriveFormName = vi.mocked(deriveFormName);
const mockWriteForm = vi.mocked(writeForm);
const mockHandleGrant = vi.mocked(handleGrant);
const mockResolveOrCreateGrantForClient = vi.mocked(resolveOrCreateGrantForClient);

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
      // Both the Action and the Flow are reported, Flow first - not the alphabetical subdirectory
      // order they were listed in ("Action > ..." sorts before "Flow > ..."), but ENTITY_REGISTRY's
      // own dependency order (see solutions.ts's sortByDependencyOrder) - an Action can reference a
      // Flow-dependent Form by id, so it always goes last. No Form in this fixture to show that
      // third step, just the Action/Flow reordering itself.
      expect(created).toEqual([
        {
          entity: expect.objectContaining({ name: "flows" }),
          baseFileName: "derived-flow-name",
        },
        {
          entity: expect.objectContaining({ name: "actions" }),
          baseFileName: "derived-action-name",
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

    // Real-world regression case: auth0-templates' own "Solution > Form > Email OTP
    // Verification" lists its Action FIRST in solution.json, then its three Flows, then its Form -
    // exactly backwards from the real dependency order (the Action's code references the Form by a
    // "$$forms:..$$" cross-reference marker, which can only resolve once the Form has been
    // imported, which itself needs its Flows imported first - see entityRegistry.ts's "actions"
    // entry and resolveCrossReferences.ts). Confirms handleSolution reorders by ENTITY_REGISTRY
    // position regardless of the manifest's own listed order, rather than requiring every
    // solution.json author to get this right by hand.
    it("writes a manifest's entries in dependency order even when it lists them out of order", async () => {
      const manifest = {
        "Action > Post-Login > Render Email Verification Form": {},
        "Flow > Generate OTP & Send Email": {},
        "Flow > User Email to Variable": {},
        "Flow > Verify OTP & Update User Email Verified": {},
        "Form > Email Verification with OTP": {},
      };
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return Object.keys(manifest).some(
          (templateName) => path === `${templatesDir}/${templateName}`
        );
      });
      mockReadFileSync.mockReturnValue(JSON.stringify(manifest));
      let nextName = 0;
      mockDeriveFlowName.mockImplementation(() => `flow-${nextName++}`);

      const created = await handleSolution(
        templateDir,
        tenantDir,
        templatesDir,
        fakePrompts()
      );

      expect(created.map((record) => record.entity.name)).toEqual([
        "flows",
        "flows",
        "flows",
        "forms",
        "actions",
      ]);
    });
  });

  describe("with a Client entry", () => {
    it("writes it with the manifest's own name override, not a second name prompt", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Client > Web Application (embedded)`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          "Client > Web Application (embedded)": {
            name: "Test user generator [NON-PRODUCTION]",
          },
        })
      );
      mockWriteClient.mockResolvedValue([
        {
          entity: { name: "clients" } as never,
          baseFileName: "Test user generator [NON-PRODUCTION]",
        },
      ]);

      await handleSolution(templateDir, tenantDir, templatesDir, fakePrompts());

      expect(mockWriteClient).toHaveBeenCalledWith(
        `${templatesDir}/Client > Web Application (embedded)`,
        tenantDir,
        "Test user generator [NON-PRODUCTION]",
        expect.anything()
      );
      expect(mockDeriveClientName).not.toHaveBeenCalled();
    });
  });

  describe("with a Grant entry", () => {
    it("delegates to handleGrant with the resolved tenant domain", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Grant > Management API > User Management`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify(["Grant > Management API > User Management"])
      );
      mockHandleGrant.mockResolvedValue([
        { entity: { name: "grants" } as never, baseFileName: "My App" },
      ]);

      const prompts = fakePrompts();
      await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(mockHandleGrant).toHaveBeenCalledWith(
        tenantDir,
        `${templatesDir}/Grant > Management API > User Management`,
        "demo.us.auth0.com",
        prompts
      );
    });

    // Real-world regression case: "Solution > Generate users for backend testing" lists exactly
    // this Client + Grant pair and nothing else - before Client/Grant support existed in
    // writeEntity, both entries silently hit the "Skipping unknown entity type" branch, so this
    // solution generated nothing at all.
    it("writes a Client and its Grant together, in dependency order", async () => {
      const manifest = {
        "Client > Web Application (embedded)": {
          name: "Test user generator [NON-PRODUCTION]",
        },
        "Grant > Management API > User Management": {},
      };
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return Object.keys(manifest).some(
          (templateName) => path === `${templatesDir}/${templateName}`
        );
      });
      mockReadFileSync.mockReturnValue(JSON.stringify(manifest));
      mockWriteClient.mockResolvedValue([
        {
          entity: { name: "clients" } as never,
          baseFileName: "Test user generator [NON-PRODUCTION]",
        },
      ]);
      mockHandleGrant.mockResolvedValue([
        { entity: { name: "grants" } as never, baseFileName: "Test user generator" },
      ]);

      const created = await handleSolution(
        templateDir,
        tenantDir,
        templatesDir,
        fakePrompts()
      );

      expect(created.map((record) => record.entity.name)).toEqual(["clients", "grants"]);
    });
  });

  describe("with matchExisting - a Client/Grant pair resolving themselves", () => {
    // The user's own correction, 2026-12-18: not a new combined "Requirement" type - each
    // component (Client, Grant) stays its own entity, declaring "try to match an existing one of
    // this shape, falling back to my own named template" independently, with the Grant naming
    // which Client entry it's for via "forClient".
    const manifest = {
      "Client > M2M Application": { matchExisting: true },
      "Grant > Management API > User Management": {
        matchExisting: true,
        forClient: "Client > M2M Application",
      },
    };

    function stub(): void {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return Object.keys(manifest).some(
          (templateName) => path === `${templatesDir}/${templateName}`
        );
      });
      mockReadFileSync.mockReturnValue(JSON.stringify(manifest));
    }

    it("resolves the Client first, then passes its result to the Grant via forClient", async () => {
      stub();
      mockDeriveClientName.mockReturnValue("M2M Application");
      mockResolveOrCreateClient.mockResolvedValue({
        created: [{ entity: { name: "clients" } as never, baseFileName: "New M2M App" }],
        client: { name: "New M2M App" },
      });
      mockResolveOrCreateGrantForClient.mockResolvedValue([
        { entity: { name: "grants" } as never, baseFileName: "New M2M App Grant" },
      ]);

      const prompts = fakePrompts();
      const created = await handleSolution(templateDir, tenantDir, templatesDir, prompts);

      expect(mockResolveOrCreateClient).toHaveBeenCalledWith(
        `${templatesDir}/Client > M2M Application`,
        tenantDir,
        "M2M Application",
        prompts
      );
      expect(mockResolveOrCreateGrantForClient).toHaveBeenCalledWith(
        `${templatesDir}/Grant > Management API > User Management`,
        tenantDir,
        { name: "New M2M App" },
        "demo.us.auth0.com",
        prompts
      );
      expect(created.map((record) => record.entity.name)).toEqual(["clients", "grants"]);
    });

    it("reports nothing new for the Client when an existing match was used", async () => {
      stub();
      mockResolveOrCreateClient.mockResolvedValue({
        created: [],
        client: { name: "Existing M2M App", client_id: "client-abc" },
      });
      mockResolveOrCreateGrantForClient.mockResolvedValue([]);

      const created = await handleSolution(
        templateDir,
        tenantDir,
        templatesDir,
        fakePrompts()
      );

      expect(mockResolveOrCreateGrantForClient).toHaveBeenCalledWith(
        `${templatesDir}/Grant > Management API > User Management`,
        tenantDir,
        { name: "Existing M2M App", client_id: "client-abc" },
        "demo.us.auth0.com",
        expect.anything()
      );
      expect(created).toEqual([]);
    });

    it("throws a clear error when a Grant's forClient doesn't match any Client entry", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Grant > Management API > User Management`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          "Grant > Management API > User Management": {
            matchExisting: true,
            forClient: "Client > Something Else",
          },
        })
      );

      await expect(
        handleSolution(templateDir, tenantDir, templatesDir, fakePrompts())
      ).rejects.toThrow(/"forClient".*hasn't been resolved yet/);
    });

    it("throws a clear error when a Grant declares matchExisting with no forClient", async () => {
      mockExistsSync.mockImplementation((path) => {
        if (path === `${templateDir}/solution.json`) return true;
        return path === `${templatesDir}/Grant > Management API > User Management`;
      });
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          "Grant > Management API > User Management": { matchExisting: true },
        })
      );

      await expect(
        handleSolution(templateDir, tenantDir, templatesDir, fakePrompts())
      ).rejects.toThrow(/declares "matchExisting" but no "forClient"/);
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
