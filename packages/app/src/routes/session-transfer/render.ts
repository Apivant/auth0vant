import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Request, Response } from "express";

import { createAuthenticationApi } from "auth0vant/packages/core/src/index.js";
import { buildLogoutUrl } from "../../buildLogoutUrl.js";
import { renderLiquidFile } from "../../liquidEngine.js";
import { pageLayout } from "../../pageLayout.js";
import { readTenantConfig } from "../../readTenantConfig.js";

export interface SessionTransferConfig {
  // Only needed for a confidential client - a public client (token_endpoint_auth_method:
  // none, e.g. Apivant Demo App) doesn't have one and can omit this.
  clientSecret?: string;
  subjectTokenType: string;
  targetInitiateLoginUri: string;
  audience?: string;
}

const PAGE_TITLE = "Session Transfer";
const dir = dirname(fileURLToPath(import.meta.url));

export async function renderSessionTransferPage({
  request,
  response,
  config,
}: {
  request: Request;
  response: Response;
  config: SessionTransferConfig;
}) {
  const tenantConfig = readTenantConfig(response.locals.tenantDataDir);
  const renderError = async (status: number, message: string) => {
    const body = await renderLiquidFile(join(dir, "render.liquid"), {
      title: PAGE_TITLE,
      state: "error",
      message,
    });
    response.status(status).send(pageLayout({ title: PAGE_TITLE, tenantConfig, body }));
  };

  const subjectToken = request.query.subject_token;
  if (typeof subjectToken !== "string" || subjectToken.length === 0) {
    await renderError(400, "Missing subject_token parameter.");
    return;
  }

  const actorToken = request.session.auth0IdToken;
  if (!actorToken) {
    await renderError(400, "No actor identity in session - please log in again.");
    return;
  }
  // Single-use: this ID token is only meant to authorize the one exchange.
  request.session.auth0IdToken = undefined;

  // The token-exchange request must come from the same client the actor logged
  // in with (set alongside auth0IdToken in renderCallbackPage) - not a separately
  // configured client, since the resulting session transfer token is meant to
  // pick up that same login session.
  const clientId = request.session.auth0ClientId;
  if (!clientId) {
    await renderError(400, "No client identity in session - please log in again.");
    return;
  }

  const authenticationApi = createAuthenticationApi(
    response.locals.auth0Domain,
    clientId,
    config.clientSecret
  );

  let sessionTransferToken: string | undefined;
  try {
    const tokens = await authenticationApi.tokenExchange({
      audience: config.audience ?? `urn:${response.locals.auth0Domain}:session_transfer`,
      subjectTokenType: config.subjectTokenType,
      subjectToken,
      actorTokenType: "urn:ietf:params:oauth:token-type:id_token",
      actorToken,
      // This backend calls Auth0 on the actor's behalf, so without this the
      // session-transfer token gets IP-bound to this server instead of the
      // browser that will redeem it.
      forwardedForIp: request.ip,
    });
    sessionTransferToken = tokens.access_token as string | undefined;
  } catch (error) {
    await renderError(
      502,
      `Unable to obtain a session transfer token: ${(error as Error).message}`
    );
    return;
  }

  if (!sessionTransferToken) {
    await renderError(502, "Unable to obtain a session transfer token.");
    return;
  }

  const targetUrl = new URL(config.targetInitiateLoginUri);
  targetUrl.searchParams.set("session_transfer_token", sessionTransferToken);

  // Redeeming a session transfer token fails with session_conflict while the
  // actor still has an active session, so route through /v2/logout first
  // (clearing that session) with returnTo pointing at the target - no
  // Management API grant needed. See the Security Model section:
  // https://auth0.com/docs/authenticate/single-sign-on/session-delegation/implement-session-delegation
  const continueUrl = buildLogoutUrl({
    loginDomain: tenantConfig.loginDomain,
    clientId,
    returnTo: targetUrl.toString(),
  });

  const body = await renderLiquidFile(join(dir, "render.liquid"), {
    title: PAGE_TITLE,
    state: "success",
    continueUrl,
  });

  response.send(pageLayout({ title: PAGE_TITLE, tenantConfig, body }));
}
