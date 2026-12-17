import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export interface UpdateUniversalLoginTemplateParams {
  // The custom page template for the New Universal Login Experience.
  body: string;
}

// https://auth0.com/docs/api/management/v2/branding/put-universal-login
//
// The API's own field for this is "template", not "body" - a GET response carries the content
// under "body" (Management.GetUniversalLoginTemplate), but PUT expects it under "template"
// (Management.UpdateUniversalLoginTemplateRequestContent). Kept as "body" on this entity's own
// params and local record so get/update use one consistent field name throughout this project;
// only this request builder needs to know about the mismatch.
export function buildUpdateUniversalLoginTemplateRequest(
  params: UpdateUniversalLoginTemplateParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:branding"], scopes);
  return {
    method: "PUT",
    path: "/branding/templates/universal-login",
    body: { template: params.body },
  };
}
