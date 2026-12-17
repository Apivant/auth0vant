import type { ManagementApiClient } from "../api-client.js";
import { buildGetEmailProviderRequest } from "./get-email-provider.js";
import { buildCreateEmailProviderRequest } from "./create-email-provider.js";
import type { CreateEmailProviderParams } from "./create-email-provider.js";
import { buildUpdateEmailProviderRequest } from "./update-email-provider.js";
import type { UpdateEmailProviderParams } from "./update-email-provider.js";
import { buildDeleteEmailProviderRequest } from "./delete-email-provider.js";

export { buildGetEmailProviderRequest } from "./get-email-provider.js";
export { buildCreateEmailProviderRequest } from "./create-email-provider.js";
export type { CreateEmailProviderParams } from "./create-email-provider.js";
export { buildUpdateEmailProviderRequest } from "./update-email-provider.js";
export type { UpdateEmailProviderParams } from "./update-email-provider.js";
export { buildDeleteEmailProviderRequest } from "./delete-email-provider.js";

// A tenant-wide singleton - no id, no list(), just a get/update pair against one fixed resource -
// same shape as universal-login-template, except this one also has real create()/delete()
// endpoints (there's no id in the path for either - "create" and "update" are two separate
// operations behind the same single logical record, the same reasoning as branding-themes', just
// without a themeId to go with it).
export const isSingleton = true;

export function createEmailProviderNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetEmailProviderRequest(scopes)),
    create: async (
      params: CreateEmailProviderParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildCreateEmailProviderRequest(params, scopes)
      ),
    update: async (
      params: UpdateEmailProviderParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateEmailProviderRequest(params, scopes)
      ),
    delete: async (scopes = defaultScopes): Promise<void> =>
      client.request<void>(buildDeleteEmailProviderRequest(scopes)),
  };
}
