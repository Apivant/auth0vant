import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Request, Response } from "express";

import { buildAuthorizeUrl } from "../../buildAuthorizeUrl.js";
import { detectLoginMethod } from "../../detectLoginMethod.js";
import { renderLiquidFile } from "../../liquidEngine.js";
import { pageLayout } from "../../pageLayout.js";
import { readTenantConfig } from "../../readTenantConfig.js";
import { getLoginDomains, getDefaultLoginDomain } from "../../loginDomain.js";

const dir = dirname(fileURLToPath(import.meta.url));

export async function handleLoginRedirect({
  request,
  response,
  env,
}: {
  request: Request;
  response: Response;
  env: NodeJS.ProcessEnv;
}) {
  const client = response.locals.client!;
  const tenantConfig = readTenantConfig(response.locals.tenantDataDir);
  const { connection, extra_params, login_domain, session_transfer_token, organization } =
    request.query as Record<string, string>;

  const extraParams: Record<string, string> = {};
  for (const line of (extra_params ?? "").split("\n")) {
    const eqIdx = line.indexOf("=");
    if (eqIdx < 1) continue;
    extraParams[line.slice(0, eqIdx).trim()] = line.slice(eqIdx + 1).trim();
  }

  // Redeeming a Session Transfer Token (e.g. from a client's initiate_login_uri
  // redirect) requires forwarding it - and an organization, if present - to
  // the fresh /authorize request. See https://auth0.com/docs/authenticate/single-sign-on/session-delegation
  if (session_transfer_token) {
    extraParams.session_transfer_token = session_transfer_token;
  }
  if (organization) {
    extraParams.organization = organization;
  }

  const loginDomains = getLoginDomains(client, tenantConfig);
  const loginDomain =
    login_domain || getDefaultLoginDomain(client, tenantConfig, loginDomains);

  const { url, state, codeVerifier, codeChallenge, scope, audience } = buildAuthorizeUrl(
    client,
    loginDomain,
    response.locals.baseUrl,
    {
      connection: connection || undefined,
      extraParams: Object.keys(extraParams).length > 0 ? extraParams : undefined,
    }
  );

  if (detectLoginMethod(client, env) === "frontend") {
    const spaLoginScript = readFileSync(
      join(dir, "..", "..", "browser", "spaLogin.js"),
      "utf-8"
    );
    const loginConfigJson = JSON.stringify({
      domain: loginDomain,
      clientId: client.client_id,
      redirectUri: `${response.locals.baseUrl}/callback/${client.client_id}`,
      state,
      codeVerifier,
      codeChallenge,
      scope,
      ...(audience ? { audience } : {}),
      ...(connection ? { connection } : {}),
      ...(Object.keys(extraParams).length > 0 ? { extraParams } : {}),
    });
    const body = await renderLiquidFile(join(dir, "render.liquid"), {
      loginConfigJson,
      spaLoginScript,
    });
    return response.send(
      pageLayout({
        title: `Redirecting - ${client.name}`,
        tenantConfig,
        body,
      })
    );
  }

  request.session.oauthState = state;
  request.session.pkceVerifier = codeVerifier;
  request.session.loginDomain = loginDomain;
  response.redirect(url);
}
