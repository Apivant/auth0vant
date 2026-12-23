import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { deriveEventStreamName, handleEventStream } from "./eventStreams.js";

const entity = findEntityDefinition("event-streams")!;

function fakePrompts({
  select,
  confirm = true,
  text = "",
}: {
  select?: (label: string, options: { label: string; value: unknown }[]) => unknown;
  confirm?: boolean;
  text?: string;
} = {}): PromptSession {
  const selectImpl = select ?? ((_label, options) => options[0]!.value);
  return {
    select: vi
      .fn()
      .mockImplementation(async (label, options) => selectImpl(label, options)),
    confirm: vi.fn().mockResolvedValue(confirm),
    text: vi.fn().mockResolvedValue(text),
  } as unknown as PromptSession;
}

async function writeLocalAction(
  tenantDir: string,
  name: string,
  id: string
): Promise<void> {
  const actionDir = join(tenantDir, "actions", name);
  await mkdir(actionDir, { recursive: true });
  await writeFile(join(actionDir, "metadata.json"), JSON.stringify({ id, name }));
}

async function writeTemplate(
  templatesRoot: string,
  name: string,
  event: Record<string, unknown>
): Promise<string> {
  const templateDir = join(templatesRoot, `Event Stream > ${name}`);
  await mkdir(templateDir, { recursive: true });
  await writeFile(join(templateDir, "event.json"), JSON.stringify(event));
  return templateDir;
}

describe("deriveEventStreamName", () => {
  it("drops the 'Event Stream > ' prefix", () => {
    expect(deriveEventStreamName("/templates/Event Stream > User Created Test")).toBe(
      "User Created Test"
    );
  });
});

describe("handleEventStream", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  describe("with no template (blank)", () => {
    it("builds the record directly from prompts, selecting every event type at once", async () => {
      dir = await mkdtemp(join(tmpdir(), "event-streams-generate-"));
      await writeLocalAction(dir, "My Action", "action_123");

      const prompts = fakePrompts({
        text: "My Stream",
        select: (label, options) =>
          label.includes("event type") ? "__all__" : options[0]!.value,
      });

      const created = await handleEventStream({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        templateDir: undefined,
        prompts,
      });

      const record = await readEntityRecord(dir, entity, "My Stream");
      expect(record.destination).toEqual({
        type: "action",
        configuration: { action_id: "action_123" },
      });
      expect(record.status).toBe("enabled");
      expect(created).toEqual([{ entity, baseFileName: "My Stream" }]);
    });
  });

  describe("with a template", () => {
    let templatesRoot: string;

    afterEach(async () => {
      await rm(templatesRoot, { recursive: true, force: true });
    });

    it("takes subscriptions/status verbatim and resolves action_id from a matching local action", async () => {
      dir = await mkdtemp(join(tmpdir(), "event-streams-generate-"));
      templatesRoot = await mkdtemp(join(tmpdir(), "event-stream-templates-"));
      await writeLocalAction(dir, "User Created Event Stream Action", "action_abc");
      const templateDir = await writeTemplate(templatesRoot, "User Created Test", {
        status: "enabled",
        subscriptions: [{ event_type: "user.created" }],
        destination: {
          type: "action",
          configuration: { action_id: "User Created Event Stream Action" },
        },
      });

      const prompts = fakePrompts();
      const created = await handleEventStream({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        templateDir,
        prompts,
      });

      // A local action already matches the template's suggested action name exactly - used
      // directly, no "which Action" prompt needed at all.
      expect(prompts.select).not.toHaveBeenCalled();
      expect(prompts.text).toHaveBeenCalledWith(
        "Event stream name (default: User Created Test)"
      );
      expect(await readEntityRecord(dir, entity, "User Created Test")).toEqual({
        name: "User Created Test",
        subscriptions: [{ event_type: "user.created" }],
        destination: { type: "action", configuration: { action_id: "action_abc" } },
        status: "enabled",
      });
      expect(created).toEqual([{ entity, baseFileName: "User Created Test" }]);
    });

    it("falls back to the normal action picker when no local action matches the suggested name", async () => {
      dir = await mkdtemp(join(tmpdir(), "event-streams-generate-"));
      templatesRoot = await mkdtemp(join(tmpdir(), "event-stream-templates-"));
      await writeLocalAction(dir, "Other Action", "action_999");
      const templateDir = await writeTemplate(templatesRoot, "User Created Test", {
        status: "disabled",
        subscriptions: [{ event_type: "user.created" }],
        destination: {
          type: "action",
          configuration: { action_id: "Some Suggested Name" },
        },
      });

      const prompts = fakePrompts();
      await handleEventStream({
        tenantsRoot: "/tenants-root",
        tenantName: "my-tenant",
        tenantDir: dir,
        templateDir,
        prompts,
      });

      expect(prompts.select).toHaveBeenCalledWith(
        "Which Action should this event stream send events to?",
        expect.anything()
      );
      const record = await readEntityRecord(dir, entity, "User Created Test");
      expect(record.destination).toEqual({
        type: "action",
        configuration: { action_id: "action_999" },
      });
      expect(record.status).toBe("disabled");
    });

    it("fails clearly when a template's destination isn't an action", async () => {
      dir = await mkdtemp(join(tmpdir(), "event-streams-generate-"));
      templatesRoot = await mkdtemp(join(tmpdir(), "event-stream-templates-"));
      const templateDir = await writeTemplate(templatesRoot, "Webhook Example", {
        status: "enabled",
        subscriptions: [{ event_type: "user.created" }],
        destination: { type: "webhook", configuration: {} },
      });

      await expect(
        handleEventStream({
          tenantsRoot: "/tenants-root",
          tenantName: "my-tenant",
          tenantDir: dir,
          templateDir,
          prompts: fakePrompts(),
        })
      ).rejects.toThrow(/only supports an "action" destination/);
    });
  });
});
