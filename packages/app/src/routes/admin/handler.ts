import type { Request, Response } from "express";

import { renderAdminPage } from "./render.js";

export function handleAdminPage({
  response,
  tenantNames,
  currentTenantName,
}: {
  response: Response;
  tenantNames: string[];
  currentTenantName: string | undefined;
}) {
  response.send(renderAdminPage({ tenantNames, currentTenantName }));
}

export async function handleAdminSwitch({
  request,
  response,
  tenantNames,
  currentTenantName,
  activateTenant,
}: {
  request: Request;
  response: Response;
  tenantNames: string[];
  currentTenantName: string | undefined;
  activateTenant: (tenantName: string) => Promise<void>;
}) {
  const tenant = (request.body as Record<string, string>).tenant;
  if (!tenant || !tenantNames.includes(tenant)) {
    response.status(400).send(
      renderAdminPage({
        tenantNames,
        currentTenantName,
        error: `Unknown tenant "${tenant}".`,
      })
    );
    return;
  }

  await activateTenant(tenant);
  response.redirect("/");
}
