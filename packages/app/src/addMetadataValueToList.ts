import { strict as assert } from "node:assert";

import type { createManagementApi } from "auth0vant/packages/core/src/index.js";

type ManagementApi = ReturnType<typeof createManagementApi>;

// Auth0's PATCH users endpoint replaces an app_metadata key wholesale rather than
// merging into it, so an existing list has to be read and merged here first.
export async function addMetadataValueToList({
  managementApi,
  userId,
  key,
  newValue,
}: {
  managementApi: ManagementApi;
  userId: string;
  key: string;
  newValue: string;
}): Promise<Record<string, unknown>> {
  assert(userId, "userId is required");

  const user = await managementApi.getUser(userId);
  // app_metadata comes back as unknown from getUser; narrowed here before reading a key off it.
  const appMetadata = (user.app_metadata ?? {}) as Record<string, unknown>;
  const existingList = Array.isArray(appMetadata[key])
    ? (appMetadata[key] as unknown[])
    : [];

  return managementApi.patchUser(userId, {
    app_metadata: { [key]: Array.from(new Set([...existingList, newValue])) },
  });
}
