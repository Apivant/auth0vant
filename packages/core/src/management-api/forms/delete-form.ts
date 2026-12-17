import type { RequestDescriptor } from "../api-client.js";
import { requireScopes } from "../requireScopes.js";

// https://auth0.com/docs/api/management/v2/forms/delete-forms-by-id
//
// No is_system-style guard here - a form has no built-in/undeletable records. There's no cross-
// entity constraint on forms either (unlike flows/flow-vault-connections) - nothing references a
// form by id, since forms sit at the top of this project's three Flows-related entities'
// dependency order (see agents/plans/021).
export function buildDeleteFormRequest(id: string, scopes?: string[]): RequestDescriptor {
  requireScopes(["delete:forms"], scopes);
  return {
    method: "DELETE",
    path: `/forms/${encodeURIComponent(id)}`,
  };
}
