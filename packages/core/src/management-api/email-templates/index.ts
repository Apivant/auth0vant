import type { ManagementApiClient } from "../api-client.js";
import { buildGetEmailTemplateRequest } from "./get-email-template.js";
import { buildCreateEmailTemplateRequest } from "./create-email-template.js";
import type { CreateEmailTemplateParams } from "./create-email-template.js";
import { buildUpdateEmailTemplateRequest } from "./update-email-template.js";
import type { UpdateEmailTemplateParams } from "./update-email-template.js";

export { buildGetEmailTemplateRequest } from "./get-email-template.js";
export { buildCreateEmailTemplateRequest } from "./create-email-template.js";
export type { CreateEmailTemplateParams } from "./create-email-template.js";
export { buildUpdateEmailTemplateRequest } from "./update-email-template.js";
export type { UpdateEmailTemplateParams } from "./update-email-template.js";

// Email templates are a fixed-name collection, not a tenant-wide singleton - see
// emailTemplatesEntity.ts for the full list of valid names (there's no list() endpoint for this
// resource at all).
export const identifierField = "template";
export const isSingleton = false;

export function createEmailTemplatesNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (
      templateName: string,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildGetEmailTemplateRequest(templateName, scopes)
      ),
    create: async (
      params: CreateEmailTemplateParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildCreateEmailTemplateRequest(params, scopes)
      ),
    update: async (
      templateName: string,
      params: UpdateEmailTemplateParams,
      scopes = defaultScopes
    ): Promise<Record<string, unknown>> =>
      client.request<Record<string, unknown>>(
        buildUpdateEmailTemplateRequest(templateName, params, scopes)
      ),
  };
}
