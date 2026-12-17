import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type CreateEmailTemplateParams = Management.CreateEmailTemplateRequestContent;

// https://auth0.com/docs/api/management/v2/email-templates/post-email-templates
export function buildCreateEmailTemplateRequest(
  params: CreateEmailTemplateParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:email_templates"], scopes);
  return { method: "POST", path: "/email-templates", body: params };
}
