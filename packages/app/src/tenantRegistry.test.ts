import { readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("node:fs", () => ({ readdirSync: vi.fn() }));

const mockReaddirSync = vi.mocked(readdirSync);

const mockDirents = [
  { name: "tenant-b", isDirectory: () => true },
  { name: "tenant-a", isDirectory: () => true },
  { name: ".hidden", isDirectory: () => true },
  { name: "readme.txt", isDirectory: () => false },
];

describe("listTenantNames", () => {
  it("lists tenant directories sorted, skipping dotfiles and non-directories", async () => {
    mockReaddirSync.mockReturnValue(mockDirents as never);
    const { listTenantNames } = await import("./tenantRegistry.js");
    expect(listTenantNames()).toEqual(["tenant-a", "tenant-b"]);
  });
});
