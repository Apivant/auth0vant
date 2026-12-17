import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/delete-phone-templates-by-id
export function buildDeletePhoneTemplateRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["delete:phone_templates"], scopes);
  return {
    method: "DELETE",
    path: `/branding/phone/templates/${encodeURIComponent(id)}`,
  };
}
