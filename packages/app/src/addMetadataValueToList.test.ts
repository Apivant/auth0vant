import { describe, expect, it, vi } from "vitest";

import { addMetadataValueToList } from "./addMetadataValueToList.js";

function makeManagementApi(appMetadata: Record<string, unknown> = {}) {
  const getUser = vi.fn().mockResolvedValue({ app_metadata: appMetadata });
  const patchUser = vi.fn().mockResolvedValue({});
  return { getUser, patchUser };
}

describe("addMetadataValueToList", () => {
  it("adds a value to a list that does not exist yet", async () => {
    const managementApi = makeManagementApi();

    await addMetadataValueToList({
      managementApi: managementApi as never,
      userId: "auth0|123",
      key: "valueList",
      newValue: "new-value",
    });

    expect(managementApi.patchUser).toHaveBeenCalledWith("auth0|123", {
      app_metadata: { valueList: ["new-value"] },
    });
  });

  it("merges a value into an existing list", async () => {
    const managementApi = makeManagementApi({ valueList: ["existing-value"] });

    await addMetadataValueToList({
      managementApi: managementApi as never,
      userId: "auth0|123",
      key: "valueList",
      newValue: "new-value",
    });

    expect(managementApi.patchUser).toHaveBeenCalledWith("auth0|123", {
      app_metadata: { valueList: ["existing-value", "new-value"] },
    });
  });

  it("does not duplicate a value already in the list", async () => {
    const managementApi = makeManagementApi({ valueList: ["existing-value"] });

    await addMetadataValueToList({
      managementApi: managementApi as never,
      userId: "auth0|123",
      key: "valueList",
      newValue: "existing-value",
    });

    expect(managementApi.patchUser).toHaveBeenCalledWith("auth0|123", {
      app_metadata: { valueList: ["existing-value"] },
    });
  });

  it("throws when userId is missing", async () => {
    const managementApi = makeManagementApi();

    await expect(
      addMetadataValueToList({
        managementApi: managementApi as never,
        userId: "",
        key: "valueList",
        newValue: "new-value",
      })
    ).rejects.toThrow("userId is required");
  });
});
