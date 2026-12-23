import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { FILTER_PRESETS, deriveLogStreamName, handleLogStream } from "./logStreams.js";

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

const [NO_FILTERS, ERRORS_AND_WARNINGS, SUCCESSES_ONLY, EXCEPT_NOISY_SUCCESSES] =
  FILTER_PRESETS;

function fakePrompts(): PromptSession {
  return {
    text: vi.fn().mockResolvedValue(""),
    select: vi.fn().mockResolvedValue(NO_FILTERS),
  } as unknown as PromptSession;
}

const template = {
  name: "{{TENANT_NAME}} - Slack Alerts",
  type: "http",
  sink: {
    httpContentFormat: "JSONARRAY",
    httpEndpoint: "{{DEPLOYED_APP_URL}}/webhooks/auth0-log-stream/{{TENANT_NAME}}",
    httpCustomHeaders: [],
  },
  isPriority: false,
};

describe("deriveLogStreamName", () => {
  it("returns the folder name after the type prefix", () => {
    const name = deriveLogStreamName("/templates/Log Stream > Slack Webhook");
    expect(name).toBe("Slack Webhook");
  });
});

const projectConfig = {
  deployed_app_base_url: "https://discounttire-dev.example.com",
};

describe("handleLogStream", () => {
  beforeEach(() => {
    mockExistsSync.mockImplementation(
      (path) =>
        typeof path === "string" &&
        (path.endsWith("log-stream.json") || path.endsWith(".auth0vant.json"))
    );
    mockReadFileSync.mockImplementation((path) =>
      typeof path === "string" && path.endsWith(".auth0vant.json")
        ? JSON.stringify(projectConfig)
        : JSON.stringify(template)
    );
    delete process.env.LOG_STREAM_AUTH_TOKEN;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.LOG_STREAM_AUTH_TOKEN;
  });

  it("reads log-stream.json from the template directory", async () => {
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      fakePrompts()
    );
    expect(mockReadFileSync).toHaveBeenCalledWith(
      "/templates/Log Stream > Slack Webhook/log-stream.json",
      "utf-8"
    );
  });

  it("substitutes the tenant name and deployed URL into the output", async () => {
    const created = await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      fakePrompts()
    );
    const [outputPath, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/log-streams/demo - Slack Alerts.json");
    const output = JSON.parse(contents as string);
    expect(output.name).toBe("demo - Slack Alerts");
    expect(output.sink.httpEndpoint).toBe(
      "https://discounttire-dev.example.com/webhooks/auth0-log-stream/demo"
    );
    expect(output.sink.httpAuthorization).toBeUndefined();
    // "log-streams" has no entityRegistry.ts entity at all - never offered for import.
    expect(created).toEqual([]);
  });

  it("asks which events to forward and omits filters for the 'no filters' preset", async () => {
    const prompts = fakePrompts();
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      prompts
    );
    expect(prompts.select).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining(
        FILTER_PRESETS.map((preset) =>
          expect.objectContaining({ label: preset.label, value: preset })
        )
      )
    );
    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string).filters).toBeUndefined();
  });

  it("applies the errors-and-warnings preset's categories", async () => {
    const prompts = fakePrompts();
    vi.mocked(prompts.select).mockResolvedValue(ERRORS_AND_WARNINGS);
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      prompts
    );
    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string).filters).toEqual(ERRORS_AND_WARNINGS.filters);
  });

  it("applies the successes-only preset's categories", async () => {
    const prompts = fakePrompts();
    vi.mocked(prompts.select).mockResolvedValue(SUCCESSES_ONLY);
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      prompts
    );
    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    expect(JSON.parse(contents as string).filters).toEqual(SUCCESSES_ONLY.filters);
  });

  it("excludes management.success from the 'except noisy successes' preset", async () => {
    const prompts = fakePrompts();
    vi.mocked(prompts.select).mockResolvedValue(EXCEPT_NOISY_SUCCESSES);
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      prompts
    );
    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    const filters = JSON.parse(contents as string).filters as Array<{ name: string }>;
    expect(filters.map((f) => f.name)).not.toContain("management.success");
    expect(filters.map((f) => f.name)).toContain("management.fail");
  });

  it("uses the provided name over the default", async () => {
    const prompts = fakePrompts();
    vi.mocked(prompts.text).mockResolvedValueOnce("Custom Stream Name");
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      prompts
    );
    const [outputPath] = mockWriteFileSync.mock.calls[0]!;
    expect(outputPath).toBe("/tenants/demo/log-streams/Custom Stream Name.json");
  });

  it("leaves a placeholder clue for the auth token instead of the real value", async () => {
    process.env.LOG_STREAM_AUTH_TOKEN = "super-secret-value";
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      fakePrompts()
    );
    const [, contents] = mockWriteFileSync.mock.calls[0]!;
    const output = JSON.parse(contents as string);
    expect(output.sink.httpAuthorization).toBe("{{LOG_STREAM_AUTH_TOKEN}}");
    expect(contents).not.toContain("super-secret-value");
  });

  it("throws when log-stream.json is missing", async () => {
    mockExistsSync.mockReturnValue(false);
    await expect(
      handleLogStream(
        "/templates/Log Stream > Slack Webhook",
        "/tenants/demo",
        "demo",
        fakePrompts()
      )
    ).rejects.toThrow(/No log-stream\.json found/);
  });

  it("throws when the output file already exists", async () => {
    mockExistsSync.mockImplementation((path) => {
      return (
        path === "/templates/Log Stream > Slack Webhook/log-stream.json" ||
        path === "/tenants/demo/log-streams/demo - Slack Alerts.json"
      );
    });
    await expect(
      handleLogStream(
        "/templates/Log Stream > Slack Webhook",
        "/tenants/demo",
        "demo",
        fakePrompts()
      )
    ).rejects.toThrow(/File already exists/);
  });

  it("throws when deployed_app_base_url is not set in the project's .auth0vant.json", async () => {
    mockExistsSync.mockImplementation(
      (path) => typeof path === "string" && path.endsWith("log-stream.json")
    );
    await expect(
      handleLogStream(
        "/templates/Log Stream > Slack Webhook",
        "/tenants/demo",
        "demo",
        fakePrompts()
      )
    ).rejects.toThrow(/deployed_app_base_url/);
  });

  it("creates the log-streams directory when it does not exist", async () => {
    await handleLogStream(
      "/templates/Log Stream > Slack Webhook",
      "/tenants/demo",
      "demo",
      fakePrompts()
    );
    expect(mockMkdirSync).toHaveBeenCalledWith("/tenants/demo/log-streams", {
      recursive: true,
    });
  });
});
