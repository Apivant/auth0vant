import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type ListPhoneTemplatesParams = Management.ListPhoneTemplatesRequestParameters;
export type PhoneTemplate = Management.PhoneTemplate;

// https://auth0.com/docs/api/management/v2/branding/get-phone-templates
//
// No pagination params exist for this endpoint (confirmed via the SDK's own
// ListPhoneTemplatesRequestParameters - just `disabled`) - there are only 5 possible template
// types per tenant (see PhoneTemplateNotificationTypeEnum), so a single call always returns
// everything there is.
export function buildListPhoneTemplatesRequest(
  params?: ListPhoneTemplatesParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:phone_templates"], scopes);
  return { method: "GET", path: "/branding/phone/templates", query: params };
}
