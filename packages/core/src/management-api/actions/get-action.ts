import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/actions/get-action
export function buildGetActionRequest(id: string, scopes?: string[]): RequestDescriptor {
  requireScopes(["read:actions"], scopes);
  return {
    method: "GET",
    path: `/actions/actions/${encodeURIComponent(id)}`,
  };
}
