import { describe, expect, it, vi } from "vitest";
import type { Auth0ManagementApiClient, EntityDefinition } from "./entityRegistry.js";
import {
  ENTITY_REGISTRY,
  entityLabel,
  findEntityDefinition,
  sortEntitiesByDisplayName,
} from "./entityRegistry.js";

describe("findEntityDefinition", () => {
  it("finds a registered entity by name", () => {
    expect(findEntityDefinition("clients")).toBe(ENTITY_REGISTRY[0]);
  });

  it("returns undefined for an unregistered entity name", () => {
    expect(findEntityDefinition("not-a-real-entity")).toBeUndefined();
  });
});

describe("entityLabel", () => {
  it("formats as '<displayName> (<name>)'", () => {
    expect(
      entityLabel({ name: "clients", displayName: "Applications" } as EntityDefinition)
    ).toBe("Applications (clients)");
  });
});

describe("sortEntitiesByDisplayName", () => {
  it("sorts alphabetically by displayName, not by registration order", () => {
    const entities = [
      { name: "mfa", displayName: "MFA (Guardian)" },
      { name: "clients", displayName: "Applications" },
      { name: "actions", displayName: "Actions" },
    ];

    expect(sortEntitiesByDisplayName(entities).map((e) => e.name)).toEqual([
      "actions",
      "clients",
      "mfa",
    ]);
  });

  it("doesn't mutate the array it's given", () => {
    const entities = [
      { name: "b", displayName: "B" },
      { name: "a", displayName: "A" },
    ];
    const original = [...entities];

    sortEntitiesByDisplayName(entities);

    expect(entities).toEqual(original);
  });

  it("every registered entity has a non-empty displayName", () => {
    for (const entity of ENTITY_REGISTRY) {
      expect(entity.displayName.length).toBeGreaterThan(0);
    }
  });
});

describe("custom-domains.publishAfterWrite", () => {
  const entity = findEntityDefinition("custom-domains")!;

  it("sets the record's domain as the tenant default when is_default is true", async () => {
    const setDefault = vi.fn().mockResolvedValue({ domain: "login.example.com" });
    const api = { customDomains: { setDefault } } as unknown as Auth0ManagementApiClient;

    const result = await entity.publishAfterWrite!(
      api,
      "cd_abc123",
      { domain: "login.example.com", is_default: true },
      { isImport: false }
    );

    expect(setDefault).toHaveBeenCalledWith({ domain: "login.example.com" });
    expect(result).toEqual({ domain: "login.example.com" });
  });

  it("does nothing when is_default is false or missing", async () => {
    const setDefault = vi.fn();
    const api = { customDomains: { setDefault } } as unknown as Auth0ManagementApiClient;

    expect(
      await entity.publishAfterWrite!(
        api,
        "cd_abc123",
        { domain: "login.example.com", is_default: false },
        { isImport: false }
      )
    ).toBeUndefined();
    expect(
      await entity.publishAfterWrite!(
        api,
        "cd_abc123",
        { domain: "login.example.com" },
        { isImport: false }
      )
    ).toBeUndefined();
    expect(setDefault).not.toHaveBeenCalled();
  });
});

describe("resource-servers", () => {
  const entity = findEntityDefinition("resource-servers")!;

  it("is registered as a non-singleton collection, identified by id", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeDefined();
    expect(entity.delete).toBeDefined();
  });

  it("names its file after the record's own name", () => {
    expect(entity.fileName({ name: "My API" })).toBe("My API");
  });

  it("list/get/create/update/delete all delegate straight to api.resourceServers", async () => {
    const list = vi.fn().mockResolvedValue([{ id: "rs_1" }]);
    const get = vi.fn().mockResolvedValue({ id: "rs_1" });
    const create = vi.fn().mockResolvedValue({ id: "rs_1" });
    const update = vi.fn().mockResolvedValue({ id: "rs_1" });
    const del = vi.fn().mockResolvedValue(undefined);
    const api = {
      resourceServers: { list, get, create, update, delete: del },
    } as unknown as Auth0ManagementApiClient;

    await entity.list!(api);
    expect(list).toHaveBeenCalled();

    await entity.get(api, "rs_1");
    expect(get).toHaveBeenCalledWith("rs_1");

    await entity.create!(api, { name: "My API", identifier: "https://api.example.com" });
    expect(create).toHaveBeenCalledWith({
      name: "My API",
      identifier: "https://api.example.com",
    });

    await entity.update!(api, "rs_1", { name: "My API" });
    expect(update).toHaveBeenCalledWith("rs_1", { name: "My API" });

    await entity.delete!(api, "rs_1");
    expect(del).toHaveBeenCalledWith("rs_1");
  });
});

describe("connections", () => {
  const entity = findEntityDefinition("connections")!;

  it("is registered as a non-singleton collection, identified by id", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeDefined();
    expect(entity.delete).toBeDefined();
  });

  it("names its file after the record's own name", () => {
    expect(entity.fileName({ name: "my-database" })).toBe("my-database");
  });

  // Full enabled_clients merge/diff behavior is connectionsEntity.ts's own job, tested in
  // connectionsEntity.test.ts - these just confirm this entity is wired to it.
  it("list() keeps only non-database connections, delegating to connectionsEntity's own listConnectionsByStrategy", async () => {
    const list = vi.fn().mockResolvedValue([
      { id: "con_1", strategy: "auth0" },
      { id: "con_2", strategy: "google-oauth2" },
    ]);
    const get = vi.fn().mockResolvedValue({ id: "con_2", strategy: "google-oauth2" });
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const api = {
      connections: { list, get, getEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(entity.list!(api)).resolves.toEqual([
      { id: "con_2", strategy: "google-oauth2", enabled_clients: [] },
    ]);
    expect(get).toHaveBeenCalledWith("con_2");
  });

  it("get/create/update/delete all delegate straight to api.connections", async () => {
    const get = vi.fn().mockResolvedValue({ id: "con_1" });
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const create = vi.fn().mockResolvedValue({ id: "con_1" });
    const update = vi.fn().mockResolvedValue({ id: "con_1" });
    const del = vi.fn().mockResolvedValue(undefined);
    const api = {
      connections: { get, getEnabledClients, create, update, delete: del },
    } as unknown as Auth0ManagementApiClient;

    await entity.get(api, "con_1");
    expect(get).toHaveBeenCalledWith("con_1");

    await entity.create!(api, { name: "my-social", strategy: "google-oauth2" });
    expect(create).toHaveBeenCalledWith({ name: "my-social", strategy: "google-oauth2" });

    await entity.update!(api, "con_1", { display_name: "My Social" });
    expect(update).toHaveBeenCalledWith("con_1", { display_name: "My Social" });

    await entity.delete!(api, "con_1");
    expect(del).toHaveBeenCalledWith("con_1");
  });

  it("publishAfterWrite syncs enabled_clients via the dedicated endpoint, not create/update", async () => {
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const updateEnabledClients = vi.fn().mockResolvedValue(undefined);
    const api = {
      connections: { getEnabledClients, updateEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(
      entity.publishAfterWrite!(
        api,
        "con_1",
        { enabled_clients: ["cl_1"] },
        { isImport: false }
      )
    ).resolves.toEqual({ enabled_clients: ["cl_1"] });
    expect(updateEnabledClients).toHaveBeenCalledWith("con_1", [
      { client_id: "cl_1", status: true },
    ]);
  });
});

describe("database-connections", () => {
  const entity = findEntityDefinition("database-connections")!;

  it("is registered as a non-singleton collection, identified by id, with customScripts as a code map", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeDefined();
    expect(entity.delete).toBeDefined();
    expect(entity.codeMapPath).toEqual(["options", "customScripts"]);
  });

  it("names its file after the record's own name", () => {
    expect(entity.fileName({ name: "my-database" })).toBe("my-database");
  });

  // Full enabled_clients merge/diff behavior is connectionsEntity.ts's own job, tested in
  // connectionsEntity.test.ts - these just confirm this entity is wired to it.
  it("list() keeps only database (strategy: auth0) connections, delegating to connectionsEntity's own listConnectionsByStrategy", async () => {
    const list = vi.fn().mockResolvedValue([
      { id: "con_1", strategy: "auth0" },
      { id: "con_2", strategy: "google-oauth2" },
    ]);
    const get = vi.fn().mockResolvedValue({
      id: "con_1",
      strategy: "auth0",
      options: { customScripts: { login: "function login() {}" } },
    });
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const api = {
      connections: { list, get, getEnabledClients },
    } as unknown as Auth0ManagementApiClient;

    await expect(entity.list!(api)).resolves.toEqual([
      {
        id: "con_1",
        strategy: "auth0",
        options: { customScripts: { login: "function login() {}" } },
        enabled_clients: [],
      },
    ]);
    expect(get).toHaveBeenCalledWith("con_1");
  });

  it("get/create/update/delete all delegate straight to api.connections", async () => {
    const get = vi.fn().mockResolvedValue({ id: "con_1" });
    const getEnabledClients = vi.fn().mockResolvedValue([]);
    const create = vi.fn().mockResolvedValue({ id: "con_1" });
    const update = vi.fn().mockResolvedValue({ id: "con_1" });
    const del = vi.fn().mockResolvedValue(undefined);
    const api = {
      connections: { get, getEnabledClients, create, update, delete: del },
    } as unknown as Auth0ManagementApiClient;

    await entity.get(api, "con_1");
    expect(get).toHaveBeenCalledWith("con_1");

    await entity.create!(api, { name: "my-database", strategy: "auth0" });
    expect(create).toHaveBeenCalledWith({ name: "my-database", strategy: "auth0" });

    await entity.update!(api, "con_1", { display_name: "My Database" });
    expect(update).toHaveBeenCalledWith("con_1", { display_name: "My Database" });

    await entity.delete!(api, "con_1");
    expect(del).toHaveBeenCalledWith("con_1");
  });
});

describe("grants", () => {
  const entity = findEntityDefinition("grants")!;

  it("is registered as a non-singleton collection, identified by id", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeDefined();
    expect(entity.delete).toBeDefined();
  });

  it("names its file after the audience and client id, sanitized for the filesystem", () => {
    expect(
      entity.fileName({
        client_id: "cl_abc123",
        audience: "https://example.us.auth0.com/api/v2/",
      })
    ).toBe("https-example.us.auth0.com-api-v2-cl_abc123");
  });

  it("falls back to default_for when there's no client_id", () => {
    expect(
      entity.fileName({
        default_for: "third_party_clients",
        audience: "https://api.example.com",
      })
    ).toBe("https-api.example.com-third_party_clients");
  });

  it("list/get/create/update/delete all delegate straight to api.clientGrants", async () => {
    const list = vi.fn().mockResolvedValue([{ id: "cgr_1" }]);
    const get = vi.fn().mockResolvedValue({ id: "cgr_1" });
    const create = vi.fn().mockResolvedValue({ id: "cgr_1" });
    const update = vi.fn().mockResolvedValue({ id: "cgr_1" });
    const del = vi.fn().mockResolvedValue(undefined);
    const api = {
      clientGrants: { list, get, create, update, delete: del },
    } as unknown as Auth0ManagementApiClient;

    await entity.list!(api);
    expect(list).toHaveBeenCalled();

    await entity.get(api, "cgr_1");
    expect(get).toHaveBeenCalledWith("cgr_1");

    await entity.create!(api, {
      client_id: "cl_abc123",
      audience: "https://api.example.com",
    });
    expect(create).toHaveBeenCalledWith({
      client_id: "cl_abc123",
      audience: "https://api.example.com",
    });

    await entity.update!(api, "cgr_1", { scope: ["read:things"] });
    expect(update).toHaveBeenCalledWith("cgr_1", { scope: ["read:things"] });

    await entity.delete!(api, "cgr_1");
    expect(del).toHaveBeenCalledWith("cgr_1");
  });
});

describe("flow-vault-connections", () => {
  const entity = findEntityDefinition("flow-vault-connections")!;

  it("is registered as a non-singleton collection, identified by id", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeDefined();
    expect(entity.delete).toBeDefined();
  });

  it("names its file after the record's own name", () => {
    expect(entity.fileName({ name: "My Connection" })).toBe("My Connection");
  });

  it("list/get/delete delegate straight to api.flowVaultConnections", async () => {
    const list = vi.fn().mockResolvedValue([{ id: "con_1" }]);
    const get = vi.fn().mockResolvedValue({ id: "con_1" });
    const del = vi.fn().mockResolvedValue(undefined);
    const api = {
      flowVaultConnections: { list, get, delete: del },
    } as unknown as Auth0ManagementApiClient;

    await entity.list!(api);
    expect(list).toHaveBeenCalled();

    await entity.get(api, "con_1");
    expect(get).toHaveBeenCalledWith("con_1");

    await entity.delete!(api, "con_1");
    expect(del).toHaveBeenCalledWith("con_1");
  });

  it("create/update restore the local setup onto the response, since the API never echoes it back", async () => {
    const create = vi.fn().mockResolvedValue({ id: "con_1", name: "My Connection" });
    const update = vi.fn().mockResolvedValue({ id: "con_1", name: "Renamed" });
    const api = {
      flowVaultConnections: { create, update },
    } as unknown as Auth0ManagementApiClient;

    await expect(
      entity.create!(api, {
        name: "My Connection",
        app_id: "SLACK",
        setup: { type: "OAUTH_APP", access_token: "a-token" },
      })
    ).resolves.toEqual({
      id: "con_1",
      name: "My Connection",
      setup: { type: "OAUTH_APP", access_token: "a-token" },
    });

    await expect(
      entity.update!(api, "con_1", {
        name: "Renamed",
        setup: { type: "OAUTH_APP", access_token: "a-new-token" },
      })
    ).resolves.toEqual({
      id: "con_1",
      name: "Renamed",
      setup: { type: "OAUTH_APP", access_token: "a-new-token" },
    });
  });
});

describe("flows", () => {
  const entity = findEntityDefinition("flows")!;

  it("is registered as a non-singleton collection, identified by id", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeDefined();
    expect(entity.delete).toBeDefined();
  });

  it("names its file after the record's own name", () => {
    expect(entity.fileName({ name: "My Flow" })).toBe("My Flow");
  });

  it("list/get/create/update/delete all delegate straight to api.flows", async () => {
    const list = vi.fn().mockResolvedValue([{ id: "fl_1" }]);
    const get = vi.fn().mockResolvedValue({ id: "fl_1" });
    const create = vi.fn().mockResolvedValue({ id: "fl_1" });
    const update = vi.fn().mockResolvedValue({ id: "fl_1" });
    const del = vi.fn().mockResolvedValue(undefined);
    const api = {
      flows: { list, get, create, update, delete: del },
    } as unknown as Auth0ManagementApiClient;

    await entity.list!(api);
    expect(list).toHaveBeenCalled();

    await entity.get(api, "fl_1");
    expect(get).toHaveBeenCalledWith("fl_1");

    await entity.create!(api, { name: "My Flow" });
    expect(create).toHaveBeenCalledWith({ name: "My Flow" });

    await entity.update!(api, "fl_1", { name: "My Flow" });
    expect(update).toHaveBeenCalledWith("fl_1", { name: "My Flow" });

    await entity.delete!(api, "fl_1");
    expect(del).toHaveBeenCalledWith("fl_1");
  });
});

describe("forms", () => {
  const entity = findEntityDefinition("forms")!;

  it("is registered as a non-singleton collection, identified by id", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeDefined();
    expect(entity.delete).toBeDefined();
  });

  it("names its file after the record's own name", () => {
    expect(entity.fileName({ name: "My Form" })).toBe("My Form");
  });

  it("list/get/create/update/delete all delegate straight to api.forms", async () => {
    const list = vi.fn().mockResolvedValue([{ id: "fm_1" }]);
    const get = vi.fn().mockResolvedValue({ id: "fm_1" });
    const create = vi.fn().mockResolvedValue({ id: "fm_1" });
    const update = vi.fn().mockResolvedValue({ id: "fm_1" });
    const del = vi.fn().mockResolvedValue(undefined);
    const api = {
      forms: { list, get, create, update, delete: del },
    } as unknown as Auth0ManagementApiClient;

    await entity.list!(api);
    expect(list).toHaveBeenCalled();

    await entity.get(api, "fm_1");
    expect(get).toHaveBeenCalledWith("fm_1");

    await entity.create!(api, { name: "My Form" });
    expect(create).toHaveBeenCalledWith({ name: "My Form" });

    await entity.update!(api, "fm_1", { name: "My Form" });
    expect(update).toHaveBeenCalledWith("fm_1", { name: "My Form" });

    await entity.delete!(api, "fm_1");
    expect(del).toHaveBeenCalledWith("fm_1");
  });
});

describe("action-modules.publishAfterWrite", () => {
  const entity = findEntityDefinition("action-modules")!;

  it("publishes a new version when all_changes_published is true", async () => {
    const publishVersion = vi.fn().mockResolvedValue({ version_number: 2 });
    const api = {
      actionModules: { publishVersion },
    } as unknown as Auth0ManagementApiClient;

    const result = await entity.publishAfterWrite!(
      api,
      "mod123",
      { all_changes_published: true },
      { isImport: false }
    );

    expect(publishVersion).toHaveBeenCalledWith("mod123");
    expect(result).toEqual({ version_number: 2 });
  });

  it("does nothing when all_changes_published is false or missing", async () => {
    const publishVersion = vi.fn();
    const api = {
      actionModules: { publishVersion },
    } as unknown as Auth0ManagementApiClient;

    expect(
      await entity.publishAfterWrite!(
        api,
        "mod123",
        { all_changes_published: false },
        { isImport: false }
      )
    ).toBeUndefined();
    expect(
      await entity.publishAfterWrite!(api, "mod123", {}, { isImport: false })
    ).toBeUndefined();
    expect(publishVersion).not.toHaveBeenCalled();
  });
});

describe("actions.publishAfterWrite", () => {
  const entity = findEntityDefinition("actions")!;

  it("deploys on push when all_changes_deployed is true", async () => {
    const deploy = vi.fn().mockResolvedValue({ status: "built" });
    const api = { actions: { deploy } } as unknown as Auth0ManagementApiClient;

    const result = await entity.publishAfterWrite!(
      api,
      "act123",
      { all_changes_deployed: true },
      { isImport: false }
    );

    expect(deploy).toHaveBeenCalledWith("act123");
    expect(result).toEqual({ status: "built" });
  });

  it("does nothing on push when all_changes_deployed is false or missing", async () => {
    const deploy = vi.fn();
    const api = { actions: { deploy } } as unknown as Auth0ManagementApiClient;

    expect(
      await entity.publishAfterWrite!(
        api,
        "act123",
        { all_changes_deployed: false },
        { isImport: false }
      )
    ).toBeUndefined();
    expect(
      await entity.publishAfterWrite!(api, "act123", {}, { isImport: false })
    ).toBeUndefined();
    expect(deploy).not.toHaveBeenCalled();
  });

  // Superseded 2026-12-2X: an import used to deploy unconditionally regardless of
  // all_changes_deployed - now that push.ts's own confirmActionDeployment prompt sets this field
  // before import ever calls create(), the decision is symmetric between push and import, keyed
  // purely off the field's own value either way (isImport is still part of the type signature -
  // other entities' publishAfterWrite still receive it - "actions" just no longer reads it).
  it("deploys on import when all_changes_deployed is true", async () => {
    const deploy = vi.fn().mockResolvedValue({ status: "built" });
    const api = { actions: { deploy } } as unknown as Auth0ManagementApiClient;

    const result = await entity.publishAfterWrite!(
      api,
      "act123",
      { all_changes_deployed: true },
      { isImport: true }
    );

    expect(deploy).toHaveBeenCalledWith("act123");
    expect(result).toEqual({ status: "built" });
  });

  it("does nothing on import when all_changes_deployed is false or missing", async () => {
    const deploy = vi.fn();
    const api = { actions: { deploy } } as unknown as Auth0ManagementApiClient;

    expect(
      await entity.publishAfterWrite!(
        api,
        "act123",
        { all_changes_deployed: false },
        { isImport: true }
      )
    ).toBeUndefined();
    expect(
      await entity.publishAfterWrite!(api, "act123", {}, { isImport: true })
    ).toBeUndefined();
    expect(deploy).not.toHaveBeenCalled();
  });
});

describe("settings", () => {
  const entity = findEntityDefinition("settings")!;

  it("is registered as a singleton, with no list/create/delete/identifierField", () => {
    expect(entity.isSingleton).toBe(true);
    expect(entity.list).toBeUndefined();
    expect(entity.create).toBeUndefined();
    expect(entity.delete).toBeUndefined();
    expect(entity.identifierField).toBeUndefined();
  });

  it("always names its file 'settings', regardless of the record", () => {
    expect(entity.fileName({})).toBe("settings");
    expect(entity.fileName({ friendly_name: "Apivant" })).toBe("settings");
  });

  it("get() and update() delegate straight to api.settings, ignoring the unused id", async () => {
    const get = vi.fn().mockResolvedValue({ friendly_name: "Apivant" });
    const update = vi.fn().mockResolvedValue({ friendly_name: "Updated" });
    const api = { settings: { get, update } } as unknown as Auth0ManagementApiClient;

    await expect(entity.get(api, "")).resolves.toEqual({ friendly_name: "Apivant" });
    expect(get).toHaveBeenCalledWith();

    await expect(entity.update!(api, "", { friendly_name: "Updated" })).resolves.toEqual({
      friendly_name: "Updated",
    });
    expect(update).toHaveBeenCalledWith({ friendly_name: "Updated" });
  });
});

describe("pages", () => {
  const entity = findEntityDefinition("pages")!;

  it("is registered as a singleton, with no list/create/delete/identifierField", () => {
    expect(entity.isSingleton).toBe(true);
    expect(entity.list).toBeUndefined();
    expect(entity.create).toBeUndefined();
    expect(entity.delete).toBeUndefined();
    expect(entity.identifierField).toBeUndefined();
  });

  it("stores its html field as an error-page.liquid sidecar, not html.liquid", () => {
    expect(entity.codeField).toBe("html");
    expect(entity.codeFileExtension).toBe(".liquid");
    expect(entity.codeSidecarBaseName).toBe("error-page");
  });

  it("always names its file 'error-page', regardless of the record", () => {
    expect(entity.fileName({})).toBe("error-page");
    expect(entity.fileName({ html: "<html>...</html>" })).toBe("error-page");
  });

  it("get() and update() delegate straight to api.errorPage, ignoring the unused id", async () => {
    const get = vi.fn().mockResolvedValue({ html: "<html>...</html>" });
    const update = vi.fn().mockResolvedValue({ html: "<html>updated...</html>" });
    const api = { errorPage: { get, update } } as unknown as Auth0ManagementApiClient;

    await expect(entity.get(api, "")).resolves.toEqual({ html: "<html>...</html>" });
    expect(get).toHaveBeenCalledWith();

    await expect(
      entity.update!(api, "", { html: "<html>updated...</html>" })
    ).resolves.toEqual({ html: "<html>updated...</html>" });
    expect(update).toHaveBeenCalledWith({ html: "<html>updated...</html>" });
  });

  it("beforeUpdate is wired to applyErrorPageMode", () => {
    // Deep coverage (mode derivation, the missing-deployed_app_base_url throw) lives in
    // errorPageUrlResolver.test.ts - this just confirms the registry actually calls it.
    expect(() =>
      entity.beforeUpdate!("/tenants/apivant-demo-00", { html: "<html>...</html>" })
    ).not.toThrow();
  });
});

describe("branding-ulp", () => {
  const entity = findEntityDefinition("branding-ulp")!;

  it("is registered as a singleton, with no list/create/identifierField, but a real delete()", () => {
    expect(entity.isSingleton).toBe(true);
    expect(entity.list).toBeUndefined();
    expect(entity.create).toBeUndefined();
    expect(entity.delete).toBeDefined();
    expect(entity.identifierField).toBeUndefined();
  });

  it("stores its body field as a .liquid sidecar", () => {
    expect(entity.codeField).toBe("body");
    expect(entity.codeFileExtension).toBe(".liquid");
  });

  it("always names its file 'template', regardless of the record", () => {
    expect(entity.fileName({})).toBe("template");
    expect(entity.fileName({ body: "<!DOCTYPE html>..." })).toBe("template");
  });

  it("get() and update() delegate straight to api.universalLoginTemplate, ignoring the unused id", async () => {
    const get = vi.fn().mockResolvedValue({ body: "<!DOCTYPE html>..." });
    const update = vi.fn().mockResolvedValue({ body: "<!DOCTYPE html>updated..." });
    const api = {
      universalLoginTemplate: { get, update },
    } as unknown as Auth0ManagementApiClient;

    await expect(entity.get(api, "")).resolves.toEqual({ body: "<!DOCTYPE html>..." });
    expect(get).toHaveBeenCalledWith();

    await expect(
      entity.update!(api, "", { body: "<!DOCTYPE html>updated..." })
    ).resolves.toEqual({ body: "<!DOCTYPE html>updated..." });
    expect(update).toHaveBeenCalledWith({ body: "<!DOCTYPE html>updated..." });
  });

  it("delete() delegates straight to api.universalLoginTemplate, ignoring the unused id", async () => {
    const deleteFn = vi.fn().mockResolvedValue(undefined);
    const api = {
      universalLoginTemplate: { delete: deleteFn },
    } as unknown as Auth0ManagementApiClient;

    await expect(entity.delete!(api, "")).resolves.toBeUndefined();
    expect(deleteFn).toHaveBeenCalledWith();
  });
});

describe("branding", () => {
  const entity = findEntityDefinition("branding")!;

  // Deeper coverage (list/get/update dispatch, the 404-skip, the get-or-create branch) lives in
  // brandingEntity.test.ts - this just confirms the registry entry itself is wired the way "mfa"
  // is: a non-singleton with a synthetic identifierField, no create/delete.
  it("is registered as a non-singleton with a synthetic identifierField, no create/delete", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeUndefined();
    expect(entity.delete).toBeUndefined();
  });

  it("names its file after the record's own synthetic id", () => {
    expect(entity.fileName({ id: "settings" })).toBe("settings");
    expect(entity.fileName({ id: "theme" })).toBe("theme");
  });
});

describe("triggers", () => {
  const entity = findEntityDefinition("triggers")!;

  // Deeper coverage (exclusion filtering, the empty-bindings case, ref-building) lives in
  // triggersEntity.test.ts - this just confirms the registry entry itself is wired the way "mfa"
  // is: a non-singleton with a synthetic identifierField, no create/delete.
  it("is registered as a non-singleton with a synthetic identifierField, no create/delete", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("trigger_id");
    expect(entity.create).toBeUndefined();
    expect(entity.delete).toBeUndefined();
  });

  it("names its file after the record's own trigger_id", () => {
    expect(entity.fileName({ trigger_id: "post-login" })).toBe("post-login");
  });
});

describe("prompts-partials", () => {
  const entity = findEntityDefinition("prompts-partials")!;

  it("is registered as a non-singleton with a synthetic identifierField, no create/real delete", () => {
    expect(entity.isSingleton).toBeUndefined();
    expect(entity.identifierField).toBe("id");
    expect(entity.create).toBeUndefined();
    expect(entity.delete).toBeUndefined();
    expect(entity.deleteByBlanking).toBeDefined();
  });

  it("stores every field but id as nested .liquid sidecars", () => {
    expect(entity.nestedCodeFields).toBe(true);
    expect(entity.codeFileExtension).toBe(".liquid");
  });

  it("names its file after the record's id", () => {
    expect(entity.fileName({ id: "login" })).toBe("login");
  });

  it("list()/get()/update() delegate to api.promptPartials", async () => {
    const get = vi.fn().mockResolvedValue({ login: { "form-content-end": "{{ a }}" } });
    const set = vi.fn().mockResolvedValue({ login: { "form-content-end": "{{ b }}" } });
    const api = { promptPartials: { get, set } } as unknown as Auth0ManagementApiClient;

    await expect(entity.get(api, "login")).resolves.toEqual({
      id: "login",
      login: { "form-content-end": "{{ a }}" },
    });
    expect(get).toHaveBeenCalledWith("login");

    await expect(
      entity.update!(api, "login", {
        id: "login",
        login: { "form-content-end": "{{ b }}" },
      })
    ).resolves.toEqual({ id: "login", login: { "form-content-end": "{{ b }}" } });
    expect(set).toHaveBeenCalledWith("login", {
      login: { "form-content-end": "{{ b }}" },
    });
  });

  it("deleteByBlanking() pushes blank content - there's no DELETE endpoint for a prompt's partials", async () => {
    const set = vi.fn().mockResolvedValue({});
    const api = { promptPartials: { set } } as unknown as Auth0ManagementApiClient;

    await entity.deleteByBlanking!(api, "login");

    expect(set).toHaveBeenCalledWith("login", {});
  });
});

describe("prompts-settings", () => {
  const entity = findEntityDefinition("prompts-settings")!;

  it("is registered as a singleton, with no list/create/delete/identifierField", () => {
    expect(entity.isSingleton).toBe(true);
    expect(entity.list).toBeUndefined();
    expect(entity.create).toBeUndefined();
    expect(entity.delete).toBeUndefined();
    expect(entity.identifierField).toBeUndefined();
  });

  it("always names its file 'prompts-settings', regardless of the record", () => {
    expect(entity.fileName({})).toBe("prompts-settings");
    expect(entity.fileName({ identifier_first: true })).toBe("prompts-settings");
  });

  it("get() and update() delegate straight to api.promptsSettings, ignoring the unused id", async () => {
    const get = vi.fn().mockResolvedValue({ identifier_first: true });
    const update = vi.fn().mockResolvedValue({ identifier_first: false });
    const api = {
      promptsSettings: { get, update },
    } as unknown as Auth0ManagementApiClient;

    await expect(entity.get(api, "")).resolves.toEqual({ identifier_first: true });
    expect(get).toHaveBeenCalledWith();

    await expect(entity.update!(api, "", { identifier_first: false })).resolves.toEqual({
      identifier_first: false,
    });
    expect(update).toHaveBeenCalledWith({ identifier_first: false });
  });
});
