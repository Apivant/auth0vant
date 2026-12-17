import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { deriveFormName, handleForm, writeForm } from "./forms.js";

const entity = findEntityDefinition("forms")!;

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

describe("deriveFormName", () => {
  it("strips the leading 'Form > ' type prefix", () => {
    expect(deriveFormName("/templates/Form > Progressive Profiling")).toBe(
      "Progressive Profiling"
    );
  });
});

describe("writeForm", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes a form with no flow_id untouched", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "form.json"),
      JSON.stringify({ id: "fm_template", nodes: [{ id: "n1" }] })
    );

    await writeForm(templateDir, dir, "My Form", fakePromptsForScript({}));

    expect(await readEntityRecord(dir, entity, "My Form")).toEqual({
      name: "My Form",
      nodes: [{ id: "n1" }],
    });
  });

  it("resolves a null flow_id placeholder against a local flow", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "form.json"),
      JSON.stringify({ nodes: [{ id: "n1", config: { flow_id: null } }] })
    );
    await mkdir(join(dir, "flows"), { recursive: true });
    await writeFile(
      join(dir, "flows", "My Flow.json"),
      JSON.stringify({ id: "fl_real123", name: "My Flow" })
    );

    await writeForm(
      templateDir,
      dir,
      "My Form",
      fakePromptsForScript({ selects: [{ name: "My Flow", id: "fl_real123" }] })
    );

    expect(await readEntityRecord(dir, entity, "My Form")).toEqual({
      name: "My Form",
      nodes: [{ id: "n1", config: { flow_id: "fl_real123" } }],
    });
  });

  it("resolves a real foreign-tenant flow_id, exported straight from another tenant", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "form.json"),
      JSON.stringify({
        nodes: [{ id: "n1", config: { flow_id: "fl_from_source_tenant_abc" } }],
      })
    );
    await mkdir(join(dir, "flows"), { recursive: true });
    await writeFile(
      join(dir, "flows", "My Flow.json"),
      JSON.stringify({ id: "fl_real123", name: "My Flow" })
    );

    await writeForm(
      templateDir,
      dir,
      "My Form",
      fakePromptsForScript({ selects: [{ name: "My Flow", id: "fl_real123" }] })
    );

    expect(await readEntityRecord(dir, entity, "My Form")).toEqual({
      name: "My Form",
      nodes: [{ id: "n1", config: { flow_id: "fl_real123" } }],
    });
  });

  it("prompts once per distinct flow_id, resolving each to a different local flow", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "form.json"),
      JSON.stringify({
        nodes: [
          { id: "n1", config: { flow_id: "Generate OTP" } },
          { id: "n2", config: { flow_id: "Verify OTP" } },
          { id: "n3", config: { flow_id: "Generate OTP" } },
        ],
      })
    );
    await mkdir(join(dir, "flows"), { recursive: true });
    await writeFile(
      join(dir, "flows", "Generate.json"),
      JSON.stringify({ id: "fl_generate", name: "Generate" })
    );
    await writeFile(
      join(dir, "flows", "Verify.json"),
      JSON.stringify({ id: "fl_verify", name: "Verify" })
    );

    const prompts = fakePromptsForScript({
      selects: [
        { name: "Generate", id: "fl_generate" },
        { name: "Verify", id: "fl_verify" },
      ],
    });
    await writeForm(templateDir, dir, "My Form", prompts);

    expect(prompts.select).toHaveBeenCalledTimes(2);
    expect(await readEntityRecord(dir, entity, "My Form")).toEqual({
      name: "My Form",
      nodes: [
        { id: "n1", config: { flow_id: "fl_generate" } },
        { id: "n2", config: { flow_id: "fl_verify" } },
        { id: "n3", config: { flow_id: "fl_generate" } },
      ],
    });
  });

  it("refuses when a flow_id placeholder exists but no local flows do", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(
      join(templateDir, "form.json"),
      JSON.stringify({ nodes: [{ id: "n1", config: { flow_id: null } }] })
    );

    await expect(
      writeForm(templateDir, dir, "My Form", fakePromptsForScript({}))
    ).rejects.toThrow("no local flows exist yet");
  });

  it("throws when form.json is missing", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });

    await expect(
      writeForm(templateDir, dir, "My Form", fakePromptsForScript({}))
    ).rejects.toThrow("No form.json found");
  });

  it("throws when the output file already exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "template");
    await mkdir(templateDir, { recursive: true });
    await writeFile(join(templateDir, "form.json"), JSON.stringify({ nodes: [] }));
    await mkdir(join(dir, "forms"), { recursive: true });
    await writeFile(
      join(dir, "forms", "My Form.json"),
      JSON.stringify({ name: "My Form" })
    );

    await expect(
      writeForm(templateDir, dir, "My Form", fakePromptsForScript({}))
    ).rejects.toThrow("File already exists");
  });
});

describe("handleForm", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("defaults the name to the template's own and reports a CreatedRecord", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "Form > Progressive Profiling");
    await mkdir(templateDir, { recursive: true });
    await writeFile(join(templateDir, "form.json"), JSON.stringify({ nodes: [] }));

    const created = await handleForm(
      templateDir,
      dir,
      fakePromptsForScript({ texts: [""] })
    );

    expect(await readEntityRecord(dir, entity, "Progressive Profiling")).toEqual({
      name: "Progressive Profiling",
      nodes: [],
    });
    expect(created).toEqual([{ entity, baseFileName: "Progressive Profiling" }]);
  });

  it("uses the provided name over the template default", async () => {
    dir = await mkdtemp(join(tmpdir(), "form-generate-"));
    const templateDir = join(dir, "Form > Progressive Profiling");
    await mkdir(templateDir, { recursive: true });
    await writeFile(join(templateDir, "form.json"), JSON.stringify({ nodes: [] }));

    const created = await handleForm(
      templateDir,
      dir,
      fakePromptsForScript({ texts: ["My Custom Name"] })
    );

    const file = await readFile(join(dir, "forms", "My Custom Name.json"), "utf-8");
    expect(JSON.parse(file).name).toBe("My Custom Name");
    expect(created).toEqual([{ entity, baseFileName: "My Custom Name" }]);
  });
});
