import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type UpdateEmailProviderParams = Management.UpdateEmailProviderRequestContent;

// https://auth0.com/docs/api/management/v2/emails/patch-provider
export function buildUpdateEmailProviderRequest(
  params: UpdateEmailProviderParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["update:email_provider"], scopes);
  return { method: "PATCH", path: "/emails/provider", body: params };
}
