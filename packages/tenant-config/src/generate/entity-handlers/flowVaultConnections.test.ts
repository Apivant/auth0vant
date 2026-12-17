import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord } from "../../localEntityFiles.js";
import { handleFlowVaultConnection } from "./flowVaultConnections.js";

const entity = findEntityDefinition("flow-vault-connections")!;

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

describe("handleFlowVaultConnection", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("scaffolds a non-AUTH0 connection with no setup at all", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-vault-connection-generate-"));

    const created = await handleFlowVaultConnection({
      tenantDir: dir,
      tenantName: "my-tenant",
      prompts: fakePromptsForScript({
        texts: ["My Slack Connection"],
        selects: ["SLACK"],
      }),
    });

    expect(await readEntityRecord(dir, entity, "My Slack Connection")).toEqual({
      name: "My Slack Connection",
      app_id: "SLACK",
    });
    expect(created).toEqual([{ entity, baseFileName: "My Slack Connection" }]);
  });

  it("ties an AUTH0 connection to a local client, with a ##NAME## placeholder for its secret", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-vault-connection-generate-"));
    await mkdir(join(dir, "clients"), { recursive: true });
    await writeFile(
      join(dir, "clients", "My App.json"),
      JSON.stringify({ name: "My App", client_id: "abc123" })
    );
    await mkdir(join(dir, "resource-servers"), { recursive: true });
    await writeFile(
      join(dir, "resource-servers", "Auth0 Management API.json"),
      JSON.stringify({
        name: "Auth0 Management API",
        is_system: true,
        identifier: "https://my-tenant.us.auth0.com/api/v2/",
      })
    );

    const created = await handleFlowVaultConnection({
      tenantDir: dir,
      tenantName: "my-tenant",
      prompts: fakePromptsForScript({
        texts: [
          "My Auth0 Connection", // connection name
          "", // audience, left blank (defaults to Management API)
          "MY_APP_CLIENT_SECRET", // env var name for the client secret
        ],
        selects: ["AUTH0", { name: "My App", client_id: "abc123" }],
      }),
    });

    expect(await readEntityRecord(dir, entity, "My Auth0 Connection")).toEqual({
      name: "My Auth0 Connection",
      app_id: "AUTH0",
      setup: {
        type: "OAUTH_APP",
        client_id: "abc123",
        client_secret: "##MY_APP_CLIENT_SECRET##",
        domain: "my-tenant.us.auth0.com",
        audience: "https://my-tenant.us.auth0.com/api/v2/",
      },
    });
    expect(created).toEqual([{ entity, baseFileName: "My Auth0 Connection" }]);

    const env = await readFile(join(dir, ".env"), "utf-8");
    expect(env).toContain("MY_APP_CLIENT_SECRET=");
  });

  it("requires a name", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-vault-connection-generate-"));
    await expect(
      handleFlowVaultConnection({
        tenantDir: dir,
        tenantName: "my-tenant",
        prompts: fakePromptsForScript({ texts: [""] }),
      })
    ).rejects.toThrow("A name is required.");
  });

  it("refuses to overwrite an existing file", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-vault-connection-generate-"));
    await mkdir(join(dir, "flow-vault-connections"), { recursive: true });
    await writeFile(
      join(dir, "flow-vault-connections", "Existing.json"),
      JSON.stringify({ name: "Existing", app_id: "SLACK" })
    );

    await expect(
      handleFlowVaultConnection({
        tenantDir: dir,
        tenantName: "my-tenant",
        prompts: fakePromptsForScript({ texts: ["Existing"], selects: ["SLACK"] }),
      })
    ).rejects.toThrow("File already exists");
  });

  it("requires at least one local client for an AUTH0 connection", async () => {
    dir = await mkdtemp(join(tmpdir(), "flow-vault-connection-generate-"));

    await expect(
      handleFlowVaultConnection({
        tenantDir: dir,
        tenantName: "my-tenant",
        prompts: fakePromptsForScript({
          texts: ["My Auth0 Connection"],
          selects: ["AUTH0"],
        }),
      })
    ).rejects.toThrow("No clients with a client_id found locally");
  });
});
