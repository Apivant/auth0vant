import type { ManagementApiClient } from "../api-client.js";
import { buildListPhoneProvidersRequest } from "./list-phone-providers.js";
import type { ListPhoneProvidersParams, PhoneProvider } from "./list-phone-providers.js";
import { buildGetPhoneProviderRequest } from "./get-phone-provider.js";
import { buildCreatePhoneProviderRequest } from "./create-phone-provider.js";
import type { CreatePhoneProviderParams } from "./create-phone-provider.js";
import { buildUpdatePhoneProviderRequest } from "./update-phone-provider.js";
import type { UpdatePhoneProviderParams } from "./update-phone-provider.js";
import { buildDeletePhoneProviderRequest } from "./delete-phone-provider.js";

export { buildListPhoneProvidersRequest } from "./list-phone-providers.js";
export type { ListPhoneProvidersParams, PhoneProvider } from "./list-phone-providers.js";
export { buildGetPhoneProviderRequest } from "./get-phone-provider.js";
export { buildCreatePhoneProviderRequest } from "./create-phone-provider.js";
export type { CreatePhoneProviderParams } from "./create-phone-provider.js";
export { buildUpdatePhoneProviderRequest } from "./update-phone-provider.js";
export type { UpdatePhoneProviderParams } from "./update-phone-provider.js";
export { buildDeletePhoneProviderRequest } from "./delete-phone-provider.js";

// A standard collection resource, identified by its own server-assigned "id" - same shape as
// phone-templates (real list()/create()/update()/delete(), no fixed path). Auth0 only allows one
// phone provider per tenant in practice, but that's enforced server-side, not modeled here - see
// packages/tenant-config/src/phoneProviderEntity.ts for how this project treats it as a singleton
// anyway (one local file, synthesizing the "nothing configured yet" 404 this API has no dedicated
// endpoint of its own to provide).
export const identifierField = "id";
export const isSingleton = false;

export function createPhoneProviderNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetPhoneProviderRequest(id, scopes)),
    list: async (
      params?: ListPhoneProvidersParams,
      scopes = defaultScopes
    ): Promise<PhoneProvider[]> => {
      const response = await client.request<{ providers?: PhoneProvider[] }>(
        buildListPhoneProvidersRequest(params, scopes)
      );
      return response.providers ?? [];
    },
    create: async (
      params: CreatePhoneProviderParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildCreatePhoneProviderRequest(params, scopes)
      ),
    update: async (
      id: string,
      params: UpdatePhoneProviderParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdatePhoneProviderRequest(id, params, scopes)
      ),
    delete: async (id: string, scopes = defaultScopes): Promise<void> =>
      client.request<void>(buildDeletePhoneProviderRequest(id, scopes)),
  };
}
