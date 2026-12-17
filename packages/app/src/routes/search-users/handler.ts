import type { Request, Response } from "express";

import { readTenantConfig } from "../../readTenantConfig.js";
import { renderSearchUsersPage } from "./render.js";

export async function handleSearchUsers({
  request,
  response,
}: {
  request: Request;
  response: Response;
}) {
  const client = response.locals.client!;
  const tenantConfig = readTenantConfig(response.locals.tenantDataDir);
  const query = (request.body as Record<string, string>).query ?? "";
  const users = await response.locals.managementApi!.getUsers(query);
  response.send(await renderSearchUsersPage(client, tenantConfig, query, users));
}
