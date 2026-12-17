import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/actions/get-action-module
export function buildGetActionModuleRequest(
  id: string,
  scopes?: string[]
): RequestDescriptor {
  requireScopes(["read:actions"], scopes);
  return {
    method: "GET",
    path: `/actions/modules/${encodeURIComponent(id)}`,
  };
}
