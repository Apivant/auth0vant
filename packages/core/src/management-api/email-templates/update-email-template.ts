import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// Omits "template" - the SDK's own SetEmailTemplateRequestContent requires it in the body even
// though it's also the path param, so the builder below fills it in from `templateName` rather
// than making every caller repeat the same value twice.
export type UpdateEmailTemplateParams = Omit<
  Management.SetEmailTemplateRequestContent,
  "template"
>;

// https://auth0.com/docs/api/management/v2/email-templates/put-email-templates-by-template-name
//
// Maps to the API's PUT ("set", full replace) rather than PATCH ("update", partial) - every other
// entity's own "update" already means "send the whole local record," matching
// universal-login-template's and prompts-partials' own PUT-based "update"/"set".
export function buildUpdateEmailTemplateRequest(
  templateName: string,
  params: UpdateEmailTemplateParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:email_templates"], scopes);
  return {
    method: "PUT",
    path: `/email-templates/${encodeURIComponent(templateName)}`,
    body: { ...params, template: templateName },
  };
}
