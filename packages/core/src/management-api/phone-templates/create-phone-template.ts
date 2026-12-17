import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";
import { sanitizeCreateContent } from "./sanitize.js";

export type CreatePhoneTemplateParams = Management.CreatePhoneTemplateRequestContent;

// Fields a pulled/copied record has that CreatePhoneTemplateRequestContent doesn't accept at all -
// id/channel/customizable/tenant are server-assigned, read-only metadata (confirmed by diffing
// GetPhoneTemplateResponseContent against this request type directly).
const STRIPPED_CREATE_FIELDS = ["id", "channel", "customizable", "tenant"] as const;

// https://auth0.com/docs/api/management/v2/branding/post-phone-templates
export function buildCreatePhoneTemplateRequest(
  params: CreatePhoneTemplateParams & {
    id?: string;
    channel?: string;
    customizable?: boolean;
    tenant?: string;
  },
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:phone_templates"], scopes);
  const stripped = stripFields(
    params as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-phone-template"
  );
  return {
    method: "POST",
    path: "/branding/phone/templates",
    body: sanitizeCreateContent(stripped),
  };
}
