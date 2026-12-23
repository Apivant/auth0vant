import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { deriveFlowName, handleFlow, writeFlow } from "./flows.js";

const entity = findEntityDefinition("flows")!;

function fakePromptsForScript({
  selects = [],
  texts = [],
}: {
  selects?: unknown[];
  texts?: string[];
}): PromptSession {
  const select = vi.fn();
  selects.forEach((value) => select.mockResolvedValueOnce(value));
  const text = vi.fn();
  texts.forEach((value) => text.mockResolvedValueOnce(value));
  return { select, text } as unknown as PromptSession;
}

describe("deriveFlowName", () => {
  it("strips the leading 'Flow > ' type prefix", () => {
    expect(deriveFlowName("/templates/Flow > Send Welcome Email")).toBe(
      "Send Welcome Email"
    );
  });
});

describe("writeFlow", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes a flow with no connection_id untouched", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "flow.json"),
      JSON.stringify({ id: "fl_template", actions: [{ id: "a1", type: "OTP" }] })
    );

    await writeFlow(templateDir, dir, "My Flow", fakePromptsForScript({}));

    expect(await readEntityRecord(dir, entity, "My Flow")).toEqual({
      name: "My Flow",
      actions: [{ id: "a1", type: "OTP" }],
    });
  });

  it("resolves a null connection_id placeholder against a local vault connection", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "flow.json"),
      JSON.stringify({ actions: [{ id: "a1", params: { connection_id: null } }] })
    );
    await mkdir(join(dir, "flow-vault-connections"), { recursive: true });
    await writeFile(
      join(dir, "flow-vault-connections", "My Connection.json"),
      JSON.stringify({ id: "con_real123", name: "My Connection", app_id: "AUTH0" })
    );

    await writeFlow(
      templateDir,
      dir,
      "My Flow",
      fakePromptsForScript({
        selects: [{ name: "My Connection", id: "con_real123" }],
      })
    );

    expect(await readEntityRecord(dir, entity, "My Flow")).toEqual({
      name: "My Flow",
      actions: [{ id: "a1", params: { connection_id: "con_real123" } }],
    });
  });

  it("resolves every null connection_id with a single prompt, even across several actions", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "flow.json"),
      JSON.stringify({
        actions: [
          { id: "a1", params: { connection_id: null } },
          { id: "a2", nested: { connection_id: null } },
        ],
      })
    );
    await mkdir(join(dir, "flow-vault-connections"), { recursive: true });
    await writeFile(
      join(dir, "flow-vault-connections", "My Connection.json"),
      JSON.stringify({ id: "con_real123", name: "My Connection", app_id: "AUTH0" })
    );

    const prompts = fakePromptsForScript({
      selects: [{ name: "My Connection", id: "con_real123" }],
    });
    await writeFlow(templateDir, dir, "My Flow", prompts);

    expect(prompts.select).toHaveBeenCalledTimes(1);
    expect(await readEntityRecord(dir, entity, "My Flow")).toEqual({
      name: "My Flow",
      actions: [
        { id: "a1", params: { connection_id: "con_real123" } },
        { id: "a2", nested: { connection_id: "con_real123" } },
      ],
    });
  });

  it("resolves a real foreign-tenant connection_id, exported straight from another tenant", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "flow.json"),
      JSON.stringify({
        actions: [{ id: "a1", params: { connection_id: "con_from_source_tenant_abc" } }],
      })
    );
    await mkdir(join(dir, "flow-vault-connections"), { recursive: true });
    await writeFile(
      join(dir, "flow-vault-connections", "My Connection.json"),
      JSON.stringify({ id: "con_real123", name: "My Connection", app_id: "AUTH0" })
    );

    await writeFlow(
      templateDir,
      dir,
      "My Flow",
      fakePromptsForScript({
        selects: [{ name: "My Connection", id: "con_real123" }],
      })
    );

    expect(await readEntityRecord(dir, entity, "My Flow")).toEqual({
      name: "My Flow",
      actions: [{ id: "a1", params: { connection_id: "con_real123" } }],
    });
  });

  it("refuses when a connection_id placeholder exists but no local vault connections do", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "flow.json"),
      JSON.stringify({ actions: [{ id: "a1", params: { connection_id: null } }] })
    );

    await expect(
      writeFlow(templateDir, dir, "My Flow", fakePromptsForScript({}))
    ).rejects.toThrow("no local flow-vault-connections exist yet");
  });

  it("throws when flow.json is missing", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });

    await expect(
      writeFlow(templateDir, dir, "My Flow", fakePromptsForScript({}))
    ).rejects.toThrow("No flow.json found");
  });

  it("throws when the output file already exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(join(templateDir, "flow.json"), JSON.stringify({ actions: [] }));
    await mkdir(join(dir, "flows"), { recursive: true });
    await writeFile(
      join(dir, "flows", "My Flow.json"),
      JSON.stringify({ name: "My Flow" })
    );

    await expect(
      writeFlow(templateDir, dir, "My Flow", fakePromptsForScript({}))
    ).rejects.toThrow("File already exists");
  });
});

describe("handleFlow", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("defaults the name to the template's own and reports a CreatedRecord", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "Flow > Send Welcome Email");
    await mkdir(templateDir, { recursive: true });
    await writeFile(join(templateDir, "flow.json"), JSON.stringify({ actions: [] }));

    const created = await handleFlow(
      templateDir,
      dir,
      fakePromptsForScript({ texts: [""] })
    );

    expect(await readEntityRecord(dir, entity, "Send Welcome Email")).toEqual({
      name: "Send Welcome Email",
      actions: [],
    });
    expect(created).toEqual([{ entity, baseFileName: "Send Welcome Email" }]);
  });

  it("uses the provided name over the template default", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-generate-"));
    const templateDir = join(dir, "Flow > Send Welcome Email");
    await mkdir(templateDir, { recursive: true });
    await writeFile(join(templateDir, "flow.json"), JSON.stringify({ actions: [] }));

    const created = await handleFlow(
      templateDir,
      dir,
      fakePromptsForScript({ texts: ["My Custom Name"] })
    );

    const file = await readFile(join(dir, "flows", "My Custom Name.json"), "utf-8");
    expect(JSON.parse(file).name).toBe("My Custom Name");
    expect(created).toEqual([{ entity, baseFileName: "My Custom Name" }]);
  });
});
