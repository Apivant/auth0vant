import { describe, expect, it, vi } from "vitest";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import {
  getRoleRecord,
  listRoleRecords,
  publishRolePermissions,
  syncRolePermissions,
} from "./rolesEntity.js";

describe("getRoleRecord", () => {
  it("merges the real permissions (sorted) onto the plain record", async () => {
    const get = vi.fn().mockResolvedValue({ id: "rol_1", name: "Admin" });
    const getPermissions = vi.fn().mockResolvedValue([
      {
        resource_server_identifier: "https://api.example.com",
        permission_name: "write:things",
      },
      {
        resource_server_identifier: "https://api.example.com",
        permission_name: "read:things",
      },
    ]);
    const api = { roles: { get, getPermissions } } as unknown as Auth0ManagementApiClient;

    await expect(getRoleRecord(api, "rol_1")).resolves.toEqual({
      id: "rol_1",
      name: "Admin",
      permissions: [
        {
          resource_server_identifier: "https://api.example.com",
          permission_name: "read:things",
        },
        {
          resource_server_identifier: "https://api.example.com",
          permission_name: "write:things",
        },
      ],
    });
  });

  it("sets permissions to [] when none are granted, rather than omitting it", async () => {
    const get = vi.fn().mockResolvedValue({ id: "rol_1", name: "Admin" });
    const getPermissions = vi.fn().mockResolvedValue([]);
    const api = { roles: { get, getPermissions } } as unknown as Auth0ManagementApiClient;

    await expect(getRoleRecord(api, "rol_1")).resolves.toEqual({
      id: "rol_1",
      name: "Admin",
      permissions: [],
    });
  });

  it("drops resource_server_name/description - read-only annotations the write endpoints don't accept", async () => {
    const get = vi.fn().mockResolvedValue({ id: "rol_1", name: "Admin" });
    const getPermissions = vi.fn().mockResolvedValue([
      {
        resource_server_identifier: "https://api.example.com",
        permission_name: "read:things",
        resource_server_name: "My API",
        description: "Read things",
      },
    ]);
    const api = { roles: { get, getPermissions } } as unknown as Auth0ManagementApiClient;

    const record = await getRoleRecord(api, "rol_1");

    expect(record.permissions).toEqual([
      {
        resource_server_identifier: "https://api.example.com",
        permission_name: "read:things",
      },
    ]);
  });
});

describe("listRoleRecords", () => {
  it("re-fetches each role's permissions via getRoleRecord", async () => {
    const list = vi.fn().mockResolvedValue([
      { id: "rol_1", name: "Admin" },
      { id: "rol_2", name: "Viewer" },
    ]);
    const get = vi.fn().mockImplementation((id: string) => Promise.resolve({ id }));
    const getPermissions = vi.fn().mockResolvedValue([]);
    const api = {
      roles: { list, get, getPermissions },
    } as unknown as Auth0ManagementApiClient;

    const result = await listRoleRecords(api);

    expect(result).toEqual([
      { id: "rol_1", permissions: [] },
      { id: "rol_2", permissions: [] },
    ]);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("never fires more than a handful of get()s at once, even for many roles", async () => {
    const list = vi
      .fn()
      .mockResolvedValue(Array.from({ length: 20 }, (_, i) => ({ id: `rol_${i}` })));
    let active = 0;
    let maxActive = 0;
    const get = vi.fn().mockImplementation(async (id: string) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      return { id };
    });
    const getPermissions = vi.fn().mockResolvedValue([]);
    const api = {
      roles: { list, get, getPermissions },
    } as unknown as Auth0ManagementApiClient;

    const result = await listRoleRecords(api);

    expect(result).toHaveLength(20);
    expect(maxActive).toBeLessThanOrEqual(5);
  });
});

describe("syncRolePermissions", () => {
  it("adds what's desired but not currently granted, and removes what's granted but not desired", async () => {
    const getPermissions = vi.fn().mockResolvedValue([
      { resource_server_identifier: "api1", permission_name: "read:things" },
      { resource_server_identifier: "api1", permission_name: "write:things" },
    ]);
    const addPermissions = vi.fn().mockResolvedValue(undefined);
    const removePermissions = vi.fn().mockResolvedValue(undefined);
    const api = {
      roles: { getPermissions, addPermissions, removePermissions },
    } as unknown as Auth0ManagementApiClient;

    const result = await syncRolePermissions(api, "rol_1", [
      { resource_server_identifier: "api1", permission_name: "read:things" },
      { resource_server_identifier: "api1", permission_name: "delete:things" },
    ]);

    expect(result).toEqual([
      { resource_server_identifier: "api1", permission_name: "delete:things" },
      { resource_server_identifier: "api1", permission_name: "read:things" },
    ]);
    expect(addPermissions).toHaveBeenCalledWith("rol_1", {
      permissions: [
        { resource_server_identifier: "api1", permission_name: "delete:things" },
      ],
    });
    expect(removePermissions).toHaveBeenCalledWith("rol_1", {
      permissions: [
        { resource_server_identifier: "api1", permission_name: "write:things" },
      ],
    });
  });

  it("calls neither add nor remove when the desired state already matches", async () => {
    const getPermissions = vi
      .fn()
      .mockResolvedValue([
        { resource_server_identifier: "api1", permission_name: "read:things" },
      ]);
    const addPermissions = vi.fn();
    const removePermissions = vi.fn();
    const api = {
      roles: { getPermissions, addPermissions, removePermissions },
    } as unknown as Auth0ManagementApiClient;

    await expect(
      syncRolePermissions(api, "rol_1", [
        { resource_server_identifier: "api1", permission_name: "read:things" },
      ])
    ).resolves.toEqual([
      { resource_server_identifier: "api1", permission_name: "read:things" },
    ]);
    expect(addPermissions).not.toHaveBeenCalled();
    expect(removePermissions).not.toHaveBeenCalled();
  });

  it("dedupes a desired list with a repeated permission", async () => {
    const getPermissions = vi.fn().mockResolvedValue([]);
    const addPermissions = vi.fn().mockResolvedValue(undefined);
    const api = {
      roles: { getPermissions, addPermissions },
    } as unknown as Auth0ManagementApiClient;

    const result = await syncRolePermissions(api, "rol_1", [
      { resource_server_identifier: "api1", permission_name: "read:things" },
      { resource_server_identifier: "api1", permission_name: "read:things" },
    ]);

    expect(result).toEqual([
      { resource_server_identifier: "api1", permission_name: "read:things" },
    ]);
    expect(addPermissions).toHaveBeenCalledWith("rol_1", {
      permissions: [
        { resource_server_identifier: "api1", permission_name: "read:things" },
      ],
    });
  });
});

describe("publishRolePermissions", () => {
  it("does nothing, and returns undefined, when the record has no permissions field", async () => {
    const addPermissions = vi.fn();
    const api = { roles: { addPermissions } } as unknown as Auth0ManagementApiClient;

    await expect(
      publishRolePermissions(api, "rol_1", { name: "Admin" })
    ).resolves.toBeUndefined();
    expect(addPermissions).not.toHaveBeenCalled();
  });

  it("syncs an explicit empty array too - revoking every permission is a real instruction", async () => {
    const getPermissions = vi
      .fn()
      .mockResolvedValue([
        { resource_server_identifier: "api1", permission_name: "read:things" },
      ]);
    const removePermissions = vi.fn().mockResolvedValue(undefined);
    const api = {
      roles: { getPermissions, removePermissions },
    } as unknown as Auth0ManagementApiClient;

    await expect(
      publishRolePermissions(api, "rol_1", { permissions: [] })
    ).resolves.toEqual({ permissions: [] });
    expect(removePermissions).toHaveBeenCalledWith("rol_1", {
      permissions: [
        { resource_server_identifier: "api1", permission_name: "read:things" },
      ],
    });
  });

  it("ignores a malformed permission entry (not an object, or missing a field)", async () => {
    const getPermissions = vi.fn().mockResolvedValue([]);
    const addPermissions = vi.fn().mockResolvedValue(undefined);
    const api = {
      roles: { getPermissions, addPermissions },
    } as unknown as Auth0ManagementApiClient;

    await publishRolePermissions(api, "rol_1", {
      permissions: [
        "not-an-object",
        { resource_server_identifier: "api1" },
        { resource_server_identifier: "api1", permission_name: "read:things" },
      ],
    });

    expect(addPermissions).toHaveBeenCalledWith("rol_1", {
      permissions: [
        { resource_server_identifier: "api1", permission_name: "read:things" },
      ],
    });
  });
});
