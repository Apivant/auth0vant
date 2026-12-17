import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

export type CreateEmailProviderParams = Management.CreateEmailProviderRequestContent;

// https://auth0.com/docs/api/management/v2/emails/post-provider
export function buildCreateEmailProviderRequest(
  params: CreateEmailProviderParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:email_provider"], scopes);
  return { method: "POST", path: "/emails/provider", body: params };
}
