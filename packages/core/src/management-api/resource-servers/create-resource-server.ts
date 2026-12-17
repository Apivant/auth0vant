import type { Management } from "auth0";

import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";
import { stripFields } from "../stripFields.js";

export type CreateResourceServerParams = Management.CreateResourceServerRequestContent;
export type ResourceServer = Management.ResourceServer;

// Fields a pulled/copied resource server record has (ResourceServer's own shape) that
// CreateResourceServerRequestContent doesn't accept - confirmed by diffing the two SDK types
// directly: id/is_system/client_id are all server-assigned, and token_lifetime_for_web is
// response-only on this endpoint (there's no way to set it through create or update at all).
const STRIPPED_CREATE_FIELDS = [
  "id",
  "is_system",
  "client_id",
  "token_lifetime_for_web",
] as const;

// https://auth0.com/docs/api/management/v2/resource-servers/post-resource-servers
//
// Auth0's own built-in resource servers ("Auth0 Management API", "Auth0 My Account API", and any
// other is_system: true record) always exist on the tenant already and can't be created through
// this endpoint - the API rejects it regardless of what local config says, so a local file
// mistakenly marked is_system is refused here rather than attempting a guaranteed-failing call.
export function buildCreateResourceServerRequest(
  params: CreateResourceServerParams,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["create:resource_servers"], scopes);

  if ((params as unknown as Record<string, unknown>).is_system === true) {
    throw new Error(
      'A resource server marked "is_system" is a built-in API (e.g. the Auth0 Management ' +
        "API) that already exists on every tenant - it can't be created through this endpoint."
    );
  }

  const body = stripFields(
    params as unknown as Record<string, unknown>,
    STRIPPED_CREATE_FIELDS,
    "create-resource-server"
  );

  return {
    method: "POST",
    path: "/resource-servers",
    body,
  };
}
