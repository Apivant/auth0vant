import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/branding/get-phone-templates-by-id
export function buildGetPhoneTemplateRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:phone_templates"], scopes);
  return { method: "GET", path: `/branding/phone/templates/${encodeURIComponent(id)}` };
}
