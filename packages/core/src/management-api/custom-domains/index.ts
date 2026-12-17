import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { buildGetCustomDomainRequest } from "./get-custom-domain.js";
import { buildListCustomDomainsRequest } from "./list-custom-domains.js";
import type { ListCustomDomainsParams } from "./list-custom-domains.js";
import { buildCreateCustomDomainRequest } from "./create-custom-domain.js";
import type { CreateCustomDomainParams } from "./create-custom-domain.js";
import { buildUpdateCustomDomainRequest } from "./update-custom-domain.js";
import type { UpdateCustomDomainParams } from "./update-custom-domain.js";
import { buildDeleteCustomDomainRequest } from "./delete-custom-domain.js";
import { buildSetDefaultCustomDomainRequest } from "./set-default-custom-domain.js";
import type { SetDefaultCustomDomainParams } from "./set-default-custom-domain.js";

export { buildGetCustomDomainRequest } from "./get-custom-domain.js";
export { buildListCustomDomainsRequest } from "./list-custom-domains.js";
export type { ListCustomDomainsParams } from "./list-custom-domains.js";
export { buildCreateCustomDomainRequest } from "./create-custom-domain.js";
export type { CreateCustomDomainParams } from "./create-custom-domain.js";
export { buildUpdateCustomDomainRequest } from "./update-custom-domain.js";
export type { UpdateCustomDomainParams } from "./update-custom-domain.js";
export { buildDeleteCustomDomainRequest } from "./delete-custom-domain.js";
export { buildSetDefaultCustomDomainRequest } from "./set-default-custom-domain.js";
export type { SetDefaultCustomDomainParams } from "./set-default-custom-domain.js";

export type CustomDomain = Management.CustomDomain;

// A standard collection resource, identified by custom_domain_id - not a tenant-wide singleton.
export const identifierField = "custom_domain_id";
export const isSingleton = false;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createCustomDomainsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, scopes = defaultScopes) =>
      client.request<CustomDomain>(buildGetCustomDomainRequest(id, scopes)),
    list: async (params?: ListCustomDomainsParams, scopes = defaultScopes) =>
      client.request<CustomDomain[]>(buildListCustomDomainsRequest(params, scopes)),
    create: async (params: CreateCustomDomainParams, scopes = defaultScopes) =>
      client.request<CustomDomain>(buildCreateCustomDomainRequest(params, scopes)),
    update: async (
      id: string,
      params: UpdateCustomDomainParams,
      scopes = defaultScopes
    ) => client.request<CustomDomain>(buildUpdateCustomDomainRequest(id, params, scopes)),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteCustomDomainRequest(id, scopes)),
    setDefault: async (params: SetDefaultCustomDomainParams, scopes = defaultScopes) =>
      client.request<CustomDomain>(buildSetDefaultCustomDomainRequest(params, scopes)),
  };
}
