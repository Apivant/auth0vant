import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Request, Response } from "express";

import { renderLiquidFile, renderLiquidString } from "../../liquidEngine.js";
import { pageLayout } from "../../pageLayout.js";
import { readErrorPage } from "../../readErrorPage.js";
import { readTenantConfig } from "../../readTenantConfig.js";

const dir = dirname(fileURLToPath(import.meta.url));

// https://auth0.com/docs/customize/login-pages/custom-error-pages
export async function handleErrorPage({
  request,
  response,
}: {
  request: Request;
  response: Response;
}) {
  const { error, error_description, tracking, client_id, connection, lang } =
    request.query as Record<string, string | undefined>;

  // The tenant's own custom template (the "pages" entity's error-page.liquid, when configured) is
  // a full, standalone HTML document the admin authored against Auth0's real variable names -
  // exactly what Auth0 itself would interpolate server-side in HTML mode, or what this route's
  // own URL mode actually serves to real users. Rendered and sent as-is, not wrapped in
  // pageLayout's app nav chrome.
  const { html } = readErrorPage(response.locals.tenantDataDir);
  if (html) {
    const rendered = await renderLiquidString(html, {
      error,
      error_description,
      tracking,
      client_id,
      connection,
      lang,
    });
    return response.status(400).send(rendered);
  }

  const tenantConfig = readTenantConfig(response.locals.tenantDataDir);

  const rows = [
    ["Error", error],
    ["Description", error_description],
    ["Tracking ID", tracking],
    ["Client ID", client_id],
    ["Connection", connection],
    ["Language", lang],
  ]
    .filter(([, value]) => Boolean(value))
    .map(([label, value]) => ({ label, value }));

  const body = await renderLiquidFile(join(dir, "render.liquid"), { rows });

  return response.status(400).send(
    pageLayout({
      title: `Error - ${tenantConfig.friendlyName}`,
      tenantConfig,
      body,
    })
  );
}
