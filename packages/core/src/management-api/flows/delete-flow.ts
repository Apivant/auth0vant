import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/flows/delete-flows-by-id
//
// No is_system-style guard here - a flow has no built-in/undeletable records. The real cross-
// entity constraint (a form still referencing this flow) is enforced one layer up, once "forms"
// exists - see packages/tenant-config/src/deleteEntity.ts and agents/plans/021.
export function buildDeleteFlowRequest(id: string, scopes?: string[]): RequestDescriptor {
  requireScopes(["delete:flows"], scopes);
  return {
    method: "DELETE",
    path: `/flows/${encodeURIComponent(id)}`,
  };
}
