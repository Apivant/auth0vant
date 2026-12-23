import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { loadProjectConfig } from "./projectConfig.js";

describe("loadProjectConfig", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("defaults to port 3000 and no deployed URL when no file exists", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));

    expect(loadProjectConfig(dir)).toEqual({ localAppPort: 3000 });
  });

  it("reads local_app_port and deployed_app_base_url from the file", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(
      join(dir, ".auth0vant.json"),
      JSON.stringify({
        local_app_port: 7387,
        deployed_app_base_url: "https://my-demo.onrender.com",
      })
    );

    expect(loadProjectConfig(dir)).toEqual({
      localAppPort: 7387,
      deployedAppBaseUrl: "https://my-demo.onrender.com",
    });
  });

  it("reads slack_webhook_url from the file", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(
      join(dir, ".auth0vant.json"),
      JSON.stringify({ slack_webhook_url: "https://hooks.slack.com/services/abc" })
    );

    expect(loadProjectConfig(dir).slackWebhookUrl).toBe(
      "https://hooks.slack.com/services/abc"
    );
  });

  it("leaves slackWebhookUrl undefined when slack_webhook_url is missing or blank", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(
      join(dir, ".auth0vant.json"),
      JSON.stringify({ slack_webhook_url: "" })
    );

    expect(loadProjectConfig(dir).slackWebhookUrl).toBeUndefined();
  });

  it("strips a trailing slash from deployed_app_base_url", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(
      join(dir, ".auth0vant.json"),
      JSON.stringify({ deployed_app_base_url: "https://my-demo.onrender.com/" })
    );

    expect(loadProjectConfig(dir).deployedAppBaseUrl).toBe(
      "https://my-demo.onrender.com"
    );
  });

  it("defaults the port when the file only sets deployed_app_base_url", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(
      join(dir, ".auth0vant.json"),
      JSON.stringify({ deployed_app_base_url: "https://my-demo.onrender.com" })
    );

    expect(loadProjectConfig(dir).localAppPort).toBe(3000);
  });

  it("ignores malformed JSON and falls back to defaults", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(join(dir, ".auth0vant.json"), "{not valid json");

    expect(loadProjectConfig(dir)).toEqual({ localAppPort: 3000 });
  });

  it("ignores a non-object JSON value and falls back to defaults", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(join(dir, ".auth0vant.json"), JSON.stringify([1, 2, 3]));

    expect(loadProjectConfig(dir)).toEqual({ localAppPort: 3000 });
  });

  it("reads app_links from the file, keyed by URL", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(
      join(dir, ".auth0vant.json"),
      JSON.stringify({
        app_links: {
          "https://example.com": "Example",
          "https://docs.example.com": "Docs",
        },
      })
    );

    expect(loadProjectConfig(dir).appLinks).toEqual({
      "https://example.com": "Example",
      "https://docs.example.com": "Docs",
    });
  });

  it("leaves appLinks undefined when app_links is missing, empty, or not an object", async () => {
    dir = await mkdtemp(join(tmpdir(), "project-config-test-"));
    await writeFile(join(dir, ".auth0vant.json"), JSON.stringify({ app_links: [1, 2] }));

    expect(loadProjectConfig(dir).appLinks).toBeUndefined();
  });
});
