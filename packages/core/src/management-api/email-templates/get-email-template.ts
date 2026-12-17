import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/email-templates/get-email-templates-by-template-name
export function buildGetEmailTemplateRequest(
  templateName: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:email_templates"], scopes);
  return { method: "GET", path: `/email-templates/${encodeURIComponent(templateName)}` };
}
