import type { Management } from "auth0";

import type { ManagementApiClient } from "../api-client.js";
import { paginateAll } from "../pagination.js";
import { buildGetFormRequest } from "./get-form.js";
import type { GetFormParams } from "./get-form.js";
import { buildListFormsRequest } from "./list-forms.js";
import type { FormSummary, ListFormsParams } from "./list-forms.js";
import { buildCreateFormRequest } from "./create-form.js";
import type { CreateFormParams } from "./create-form.js";
import { buildUpdateFormRequest } from "./update-form.js";
import type { UpdateFormParams } from "./update-form.js";
import { buildDeleteFormRequest } from "./delete-form.js";

export { buildGetFormRequest } from "./get-form.js";
export type { GetFormParams } from "./get-form.js";
export { buildListFormsRequest } from "./list-forms.js";
export type { FormSummary, ListFormsParams } from "./list-forms.js";
export { buildCreateFormRequest } from "./create-form.js";
export type { CreateFormParams } from "./create-form.js";
export { buildUpdateFormRequest } from "./update-form.js";
export type { UpdateFormParams } from "./update-form.js";
export { buildDeleteFormRequest } from "./delete-form.js";

// The get/create/update response shape - includes messages/languages/translations/nodes/start/
// ending/style. list() also returns this full shape now (expanded from the list endpoint's own
// thinner FormSummary - see this namespace's own list() for why).
export type Form = Management.GetFormResponseContent;

// A standard collection resource, identified by id - not a tenant-wide singleton.
export const identifierField = "id";
export const isSingleton = false;

export type ListAllFormsParams = Omit<ListFormsParams, "page" | "include_totals">;

// Every method below takes a trailing, optional `scopes` - see clients/index.ts for the full
// rationale (shared by every entity namespace in this directory).
export function createFormsNamespace(
  client: ManagementApiClient,
  defaultScopes?: string[]
) {
  return {
    get: async (id: string, params?: GetFormParams, scopes = defaultScopes) =>
      client.request<Form>(buildGetFormRequest(id, params, scopes)),
    // GET /forms itself only ever returns FormSummary - missing messages/languages/
    // translations/nodes/start/ending/style entirely, which is the form's whole actual content
    // (see ../README.md). Ported from auth0-deploy-cli's own FormsHandler.getForms, which does
    // the same list-then-get expansion for exactly this reason (confirmed against its real
    // source) - a bulk pull has to see this full shape too, or it silently writes a form with no
    // content at all to every local file.
    list: async (
      params?: ListAllFormsParams,
      scopes = defaultScopes
    ): Promise<Form[]> => {
      const summaries = await paginateAll<FormSummary>(
        (pageParams) =>
          client.request<FormSummary[]>(
            buildListFormsRequest({ ...params, ...pageParams }, scopes)
          ),
        { perPage: params?.per_page ?? undefined }
      );

      const forms: Form[] = [];
      for (const summary of summaries) {
        forms.push(
          await client.request<Form>(buildGetFormRequest(summary.id, undefined, scopes))
        );
      }
      return forms;
    },
    create: async (params: CreateFormParams, scopes = defaultScopes) =>
      client.request<Form>(buildCreateFormRequest(params, scopes)),
    update: async (id: string, params: UpdateFormParams, scopes = defaultScopes) =>
      client.request<Form>(buildUpdateFormRequest(id, params, scopes)),
    delete: async (id: string, scopes = defaultScopes) =>
      client.request<void>(buildDeleteFormRequest(id, scopes)),
  };
}
