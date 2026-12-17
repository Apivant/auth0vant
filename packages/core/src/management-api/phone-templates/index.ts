import type { ManagementApiClient } from "../api-client.js";
import { buildListPhoneTemplatesRequest } from "./list-phone-templates.js";
import type { ListPhoneTemplatesParams, PhoneTemplate } from "./list-phone-templates.js";
import { buildGetPhoneTemplateRequest } from "./get-phone-template.js";
import { buildCreatePhoneTemplateRequest } from "./create-phone-template.js";
import type { CreatePhoneTemplateParams } from "./create-phone-template.js";
import { buildUpdatePhoneTemplateRequest } from "./update-phone-template.js";
import type { UpdatePhoneTemplateParams } from "./update-phone-template.js";
import { buildDeletePhoneTemplateRequest } from "./delete-phone-template.js";

export { buildListPhoneTemplatesRequest } from "./list-phone-templates.js";
export type { ListPhoneTemplatesParams, PhoneTemplate } from "./list-phone-templates.js";
export { buildGetPhoneTemplateRequest } from "./get-phone-template.js";
export { buildCreatePhoneTemplateRequest } from "./create-phone-template.js";
export type { CreatePhoneTemplateParams } from "./create-phone-template.js";
export { buildUpdatePhoneTemplateRequest } from "./update-phone-template.js";
export type { UpdatePhoneTemplateParams } from "./update-phone-template.js";
export { buildDeletePhoneTemplateRequest } from "./delete-phone-template.js";

// A standard collection resource, identified by its own server-assigned "id" - not a tenant-wide
// singleton, and not a fixed-name synthesized set like email-templates (this one has a real
// list() endpoint).
export const identifierField = "id";
export const isSingleton = false;

export function createPhoneTemplatesNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, scopes = defaultScopes): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(buildGetPhoneTemplateRequest(id, scopes)),
    list: async (
      params?: ListPhoneTemplatesParams,
      scopes = defaultScopes
    ): Promise<PhoneTemplate[]> => {
      const response = await client.request<{ templates?: PhoneTemplate[] }>(
        buildListPhoneTemplatesRequest(params, scopes)
      );
      return response.templates ?? [];
    },
    create: async (
      params: CreatePhoneTemplateParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildCreatePhoneTemplateRequest(params, scopes)
      ),
    update: async (
      id: string,
      params: UpdatePhoneTemplateParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdatePhoneTemplateRequest(id, params, scopes)
      ),
    delete: async (id: string, scopes = defaultScopes): Promise<void> =>
      client.request<void>(buildDeletePhoneTemplateRequest(id, scopes)),
  };
}
