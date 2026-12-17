import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";
import { sanitizeUpdateContent } from "./sanitize.js";

export type UpdatePhoneTemplateParams = Management.UpdatePhoneTemplateRequestContent;

// Fields a pulled/copied record has that UpdatePhoneTemplateRequestContent doesn't accept at all -
// id/channel/customizable/tenant are server-assigned, read-only metadata (same as create's own
// list), and "type" is immutable once a template is created (confirmed: the SDK's own update
// request type has no "type" field at all, unlike create's).
const STRIPPED_UPDATE_FIELDS = [
  "id",
  "channel",
  "customizable",
  "tenant",
  "type",
] as const;

// https://auth0.com/docs/api/management/v2/branding/patch-phone-templates-by-id
export function buildUpdatePhoneTemplateRequest(
  id: string,
  params: UpdatePhoneTemplateParams & {
    id?: string;
    channel?: string;
    customizable?: boolean;
    tenant?: string;
    type?: string;
  },
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:phone_templates"], scopes);
  const stripped = stripFields(
    params as Record<string, unknown>,
    STRIPPED_UPDATE_FIELDS,
    "update-phone-template"
  );
  return {
    method: "PATCH",
    path: `/branding/phone/templates/${encodeURIComponent(id)}`,
    body: sanitizeUpdateContent(stripped),
  };
}
